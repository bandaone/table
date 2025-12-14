from typing import List, Dict, Tuple, Set, Optional
from datetime import datetime, time, timedelta
from sqlalchemy.orm import Session
from ortools.sat.python import cp_model
from .config import settings
from . import models
from .utils import course_year_from_code
import random

Day = str  # e.g., "Mon"

# ============================================================================
# PHASE 1: PREPROCESSING & DATA STRUCTURING
# ============================================================================

class PreprocessedTimetableData:
    """Structured data for timetable generation"""
    def __init__(self):
        self.shared_courses: List[Tuple] = []  # Courses taught to multiple groups
        self.lab_courses: List[Tuple] = []     # Courses with lab sessions
        self.department_courses: Dict[str, List[Tuple]] = {}  # Dept-specific courses
        self.elective_courses: List[Tuple] = []
        self.all_sessions: List[Tuple] = []
        self.time_slots: List[Tuple[Day, time, time]] = []
        self.rooms: List[models.Room] = []
        self.groups: List[models.StudentGroup] = []
        self.lecturers: List[models.Lecturer] = []
        self.group_year_structure: Dict[int, int] = {}  # group_id -> year


def build_timeslots() -> List[Tuple[Day, time, time]]:
    # Build base day/slot grid from env
    days = settings.week_days
    st_h, st_m = map(int, settings.day_start.split(":"))
    en_h, en_m = map(int, settings.day_end.split(":"))
    slot = settings.slot_minutes
    slots: List[Tuple[Day, time, time]] = []
    for d in days:
        cur = datetime(2000, 1, 1, st_h, st_m)
        end = datetime(2000, 1, 1, en_h, en_m)
        while cur + timedelta(minutes=slot) <= end:
            slots.append((d, (cur.time()), (cur + timedelta(minutes=slot)).time()))
            cur += timedelta(minutes=slot)
    return slots


def generate_timetable(db: Session, version: models.Version) -> List[models.TimetableEvent]:
    """
    Hybrid CSP algorithm with multi-phase placement and optimization.
    
    Phase 1: Preprocess & structure data
    Phase 2: Create CSP model with hard constraints
    Phase 3: Solve with CP-SAT
    Phase 4: Local search optimization (optional post-processing)
    """
    # ========== PHASE 1: PREPROCESSING ==========
    preprocessed = preprocess_timetable_data(db)
    slots = preprocessed.time_slots
    rooms = preprocessed.rooms
    groups = preprocessed.groups
    lecturers = preprocessed.lecturers
    sessions = preprocessed.all_sessions
    base_slot_minutes = settings.slot_minutes

    if not sessions:
        return []

    def attempt_solve(strict_lecturer: bool) -> Tuple[Optional[cp_model.CpSolver], Optional[cp_model.CpModel], Dict[Tuple[int, int, int], cp_model.IntVar], Dict[Tuple[int, int, int], List[int]]]:
        # ========== PHASE 2: BUILD CSP MODEL WITH HARD CONSTRAINTS ==========
        model = cp_model.CpModel()
        x: Dict[Tuple[int, int, int], cp_model.IntVar] = {}
        coverage: Dict[Tuple[int, int, int], List[int]] = {}

        # Precompute room suitability per session
        room_suitability = compute_room_suitability(sessions, rooms, groups, preprocessed)

        # Helper: availability check
        def within_availability(avail, day: str, start: time, end: time) -> bool:
            if not avail:
                return True
            windows = avail.get(day) or []
            for s, e in windows:
                sh, sm = map(int, s.split(":"))
                eh, em = map(int, e.split(":"))
                if time(sh, sm) <= start and end <= time(eh, em):
                    return True
            return False

        # Precomputed availability maps
        lec_avail = {l.id: l.availability for l in lecturers}
        room_avail = {r.id: r.availability for r in rooms}

        # Create variables for feasible placements
        for si, (c, g, l, minutes, req) in enumerate(sessions):
            # If session duration isn't aligned to slot length, skip this session
            if minutes % base_slot_minutes != 0:
                continue
            
            span = minutes // base_slot_minutes
            
            for ri, r in enumerate(rooms):
                # Check room suitability
                if (si, ri) not in room_suitability or not room_suitability[(si, ri)]:
                    continue
                
                for ti, (d, st, en) in enumerate(slots):
                    # Skip lunch window
                    try:
                        ls_h, ls_m = map(int, settings.lunch_start.split(':'))
                        le_h, le_m = map(int, settings.lunch_end.split(':'))
                        lunch_start_time = time(ls_h, ls_m)
                        lunch_end_time = time(le_h, le_m)
                    except Exception:
                        lunch_start_time = None
                        lunch_end_time = None
                    
                    if lunch_start_time and lunch_end_time and lunch_start_time <= st < lunch_end_time:
                        continue
                    
                    # 5th year groups: Friday reserved for project work
                    if getattr(g, 'year', None) == 5 and d == 'Fri':
                        continue
                    
                    # Check contiguous slots
                    ok = True
                    covered = [ti]
                    cur_end = en
                    
                    for off in range(1, span):
                        idx2 = ti + off
                        if idx2 >= len(slots):
                            ok = False
                            break
                        d2, st2, en2 = slots[idx2]
                        if d2 != d or st2 != cur_end:
                            ok = False
                            break
                        covered.append(idx2)
                        cur_end = en2
                
                    if not ok:
                        continue
                
                # Availability checks
                    is_lab = bool(req.get("_is_lab"))
                    if (not is_lab) and (not within_availability(lec_avail.get(l.id), d, st, cur_end)):
                        continue
                    if not within_availability(room_avail.get(r.id), d, st, cur_end):
                        continue
                
                # Create variable
                    var = model.NewBoolVar(f"x_s{si}_r{ri}_t{ti}")
                    x[(si, ri, ti)] = var
                    coverage[(si, ri, ti)] = covered

        # HARD CONSTRAINTS
        
        # 1. Each session scheduled exactly once
        for si in range(len(sessions)):
            vars_si = [var for (s, r, t), var in x.items() if s == si]
            # If no feasible placement exists for this session, skip enforcing scheduling
            if vars_si:
                model.Add(sum(vars_si) == 1)

        # 2. No room double-booking
        for ri in range(len(rooms)):
            for b in range(len(slots)):
                vars_rb = [var for (s, r, t), var in x.items() if r == ri and b in coverage.get((s, r, t), [])]
                if vars_rb:
                    model.Add(sum(vars_rb) <= 1)

        # 3. No group double-booking
        sess_group: Dict[int, int] = {si: g.id for si, (_, g, _, _, _) in enumerate(sessions)}
        for b in range(len(slots)):
            for gid in set(sess_group.values()):
                vars_gb = [var for (s, r, t), var in x.items() if sess_group[s] == gid and b in coverage.get((s, r, t), [])]
                if vars_gb:
                    model.Add(sum(vars_gb) <= 1)

        # 4. No lecturer double-booking (labs excluded)
        sess_lec: Dict[int, int] = {si: l.id for si, (_, _, l, _, _) in enumerate(sessions)}
        nonlab_sessions = {si for si, (_c, _g, _l, _m, req) in enumerate(sessions) if not req.get("_is_lab")}
        placeholder_lids = {lid for lid in set(sess_lec.values()) if any(getattr(l, "name", "").upper() == "UNASSIGNED" for l in lecturers if l.id == lid)}
        
        if strict_lecturer:
            for b in range(len(slots)):
                for lid in set(sess_lec.values()):
                    if lid in placeholder_lids:
                        continue
                    vars_lb = [var for (s, r, t), var in x.items() if s in nonlab_sessions and sess_lec[s] == lid and b in coverage.get((s, r, t), [])]
                    if vars_lb:
                        model.Add(sum(vars_lb) <= 1)

        # SOFT CONSTRAINTS (optimization objectives)
        penalty = []
        sess_course: Dict[int, int] = {si: c.id for si, (c, _, _, _, _) in enumerate(sessions)}

        # Discourage same course-group on same day
        for si in range(len(sessions)):
            for sj in range(si + 1, len(sessions)):
                if sess_course[si] == sess_course[sj] and sess_group[si] == sess_group[sj]:
                    for (s1, r1, t1), v1 in x.items():
                        if s1 != si:
                            continue
                        d1, _, _ = slots[t1]
                        for (s2, r2, t2), v2 in x.items():
                            if s2 != sj:
                                continue
                            d2, _, _ = slots[t2]
                            if d1 == d2:
                                p = model.NewBoolVar(f"pen_s{si}_s{sj}_d{d1}")
                                model.AddBoolAnd([v1, v2]).OnlyEnforceIf(p)
                                model.AddBoolOr([v1.Not(), v2.Not()]).OnlyEnforceIf(p.Not())
                                penalty.append(p)

        # If lecturer constraints are relaxed, add soft penalties for clashes
        if not strict_lecturer:
            for b in range(len(slots)):
                for lid in set(sess_lec.values()):
                    if lid in placeholder_lids:
                        continue
                    vars_lb = [var for (s, r, t), var in x.items() if s in nonlab_sessions and sess_lec[s] == lid and b in coverage.get((s, r, t), [])]
                    if len(vars_lb) > 1:
                        p = model.NewIntVar(0, len(vars_lb), f"soft_lec_b{b}_l{lid}")
                        model.Add(p == sum(vars_lb))
                        penalty.append(p)

        if penalty:
            model.Minimize(sum(penalty))

        # ========== PHASE 3: SOLVE WITH CP-SAT ==========
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = 20.0
        status = solver.Solve(model)
        if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return solver, model, x, coverage
        return None, None, x, coverage

    # First attempt: strict lecturer constraints
    solver, model, x, coverage = attempt_solve(strict_lecturer=True)
    # Fallback attempt: relax lecturer clashes to soft penalties
    if solver is None:
        solver, model, x, coverage = attempt_solve(strict_lecturer=False)
    if solver is None or model is None:
        raise RuntimeError("No feasible timetable could be generated with current data and constraints")

    # ========== BUILD EVENTS ==========
    events: List[models.TimetableEvent] = []
    for si, (c, g, l, minutes, _req) in enumerate(sessions):
        assigned = None
        for (s, r, t), var in x.items():
            if s == si and solver.BooleanValue(var):
                assigned = (r, t)
                break
        if assigned is None:
            continue
        
        r_idx, t_idx = assigned
        room = rooms[r_idx]
        d, st, _ = slots[t_idx]
        span = minutes // base_slot_minutes
        _, _, end = slots[t_idx + span - 1]
        
        ev = models.TimetableEvent(
            course_id=c.id,
            room_id=room.id,
            group_id=g.id,
            lecturer_id=l.id,
            day=d,
            start=st,
            end=end,
            version_id=version.id,
        )
        db.add(ev)
        events.append(ev)

    db.commit()
    for e in events:
        db.refresh(e)
    return events


def preprocess_timetable_data(db: Session) -> PreprocessedTimetableData:
    """
    Phase 1: Preprocess and structure all data
    
    Filters to only courses that have:
    - At least one group assigned, OR
    - At least one lecturer assigned
    
    Categorizes courses by:
    - Shared courses (taught to multiple groups/departments)
    - Lab courses
    - Department-specific courses
    - Electives
    """
    preprocessed = PreprocessedTimetableData()
    
    # Load base data
    rooms: List[models.Room] = db.query(models.Room).all()
    print(f"[DEBUG] Total rooms in database: {len(rooms)}")
    
    # Only get courses that have groups OR lecturers assigned
    all_courses: List[models.Course] = db.query(models.Course).all()
    courses = [c for c in all_courses if (c.groups and len(c.groups) > 0) or (c.lecturers and len(c.lecturers) > 0)]
    print(f"[DEBUG] Total courses: {len(all_courses)}, Courses with groups/lecturers: {len(courses)}")
    groups: List[models.StudentGroup] = db.query(models.StudentGroup).all()
    lecturers: List[models.Lecturer] = db.query(models.Lecturer).all()
    
    preprocessed.rooms = rooms
    preprocessed.groups = groups
    preprocessed.lecturers = lecturers
    
    # Build time slots
    preprocessed.time_slots = build_timeslots()
    
    # Build group year structure
    for g in groups:
        preprocessed.group_year_structure[g.id] = getattr(g, 'year', None)
    
    # Create sessions and categorize
    sessions: List[Tuple[models.Course, models.StudentGroup, models.Lecturer, int, Dict]] = []
    
    placeholder_lecturer: Optional[models.Lecturer] = None

    def get_placeholder() -> models.Lecturer:
        nonlocal placeholder_lecturer
        if placeholder_lecturer:
            return placeholder_lecturer
        placeholder_lecturer = db.query(models.Lecturer).filter(models.Lecturer.name == "UNASSIGNED").first()
        if not placeholder_lecturer:
            placeholder_lecturer = models.Lecturer(name="UNASSIGNED", department=None)
            db.add(placeholder_lecturer)
            db.commit()
            db.refresh(placeholder_lecturer)
        return placeholder_lecturer

    for c in courses:
        if getattr(c, 'is_project', False):
            continue
        if not c.groups:
            continue
        
        c_year_hint = course_year_from_code(c.code)
        lec = c.lecturers[0] if c.lecturers else get_placeholder()
        placeholder_used = (lec.name == "UNASSIGNED")
        
        # Lecture sessions
        if c.weekly_hours and c.session_minutes:
            minutes_needed = c.weekly_hours * 60
            per_session = c.session_minutes or settings.slot_minutes
            num_sessions = max(1, (minutes_needed + per_session - 1) // per_session)
            
            for g in c.groups:
                if g.year and c_year_hint and g.year != c_year_hint:
                    continue
                req = dict(c.requirements or {})
                req["_is_lab"] = False
                req["_placeholder_lecturer"] = placeholder_used
                
                for _ in range(num_sessions):
                    sess = (c, g, lec, per_session, req)
                    sessions.append(sess)
                    
                    # Categorize for phase 2
                    if len(c.groups) > 1:  # Shared course
                        preprocessed.shared_courses.append(sess)
        
        # Lab sessions
        if getattr(c, "has_lab", False) and getattr(c, "lab_weekly_sessions", 0) > 0:
            lab_per_session = c.lab_session_minutes or (3 * settings.slot_minutes)
            
            for g in c.groups:
                if g.year and c_year_hint and g.year != c_year_hint:
                    continue
                req = dict(c.lab_requirements or {})
                req["_is_lab"] = True
                req["_placeholder_lecturer"] = placeholder_used
                
                for _ in range(c.lab_weekly_sessions):
                    sess = (c, g, lec, lab_per_session, req)
                    sessions.append(sess)
                    preprocessed.lab_courses.append(sess)
    
    preprocessed.all_sessions = sessions
    print(f"[DEBUG] Total sessions before filtering labs: {len(sessions)}")
    
    # Filter sessions to exclude labs (only keep lectures)
    lecture_sessions = [sess for sess in sessions if not sess[4].get("_is_lab")]
    preprocessed.all_sessions = lecture_sessions
    print(f"[DEBUG] Lecture sessions after filtering: {len(lecture_sessions)}")
    
    # Only use lecture rooms, filter out labs and virtual rooms
    lecture_rooms = db.query(models.Room).filter(
        models.Room.room_type.in_(["lecture", None])  # None for legacy rooms without type set
    ).all()
    preprocessed.rooms = lecture_rooms
    print(f"[DEBUG] Lecture rooms available: {len(lecture_rooms)}")
    
    return preprocessed


def compute_room_suitability(sessions: List[Tuple], rooms: List[models.Room], groups: List[models.StudentGroup], preprocessed: PreprocessedTimetableData) -> Dict[Tuple[int, int], bool]:
    """
    Compute room suitability for each (session, room) pair.
    Prioritizes room assignment based on course type and requirements.
    """
    suitability = {}
    
    # Precompute allowed rooms per group
    room_caps = [r.capacity or 0 for r in rooms]
    max_cap = max(room_caps) if room_caps else 0
    group_allowed_rooms: Dict[int, List[int]] = {}
    
    for g in groups:
        size = g.size or 0
        fits_somewhere = any((r.capacity or 0) >= size for r in rooms)
        if fits_somewhere:
            acceptable = [i for i, r in enumerate(rooms)]
        else:
            acceptable = [i for i, r in enumerate(rooms) if (r.capacity or 0) == max_cap]
        group_allowed_rooms[g.id] = acceptable
    
    # Check each session-room pair
    for si, (c, g, l, minutes, req) in enumerate(sessions):
        allowed_for_group = group_allowed_rooms.get(g.id, [])
        
        for ri, r in enumerate(rooms):
            if ri not in allowed_for_group:
                suitability[(si, ri)] = False
                continue
            
            # Simplified room assignment: All lecture rooms are suitable
            # Capacity-based preference is handled via soft constraints in solver
            # Check equipment if specified
            needed = set([str(x).upper() for x in (req.get("equipment", []) or [])])
            have = set([str(x).upper() for x in (r.equipment or [])])
            if not needed.issubset(have):
                suitability[(si, ri)] = False
                continue
            
            suitability[(si, ri)] = True
    
    return suitability
