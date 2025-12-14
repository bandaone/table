from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from datetime import time
from fastapi.responses import JSONResponse
import json
import os
from datetime import datetime

from ..database import get_db, SessionLocal
from .. import schemas, models, crud
from ..solver import generate_timetable
from ..config import settings
from ..utils import check_conflicts
from ..services.pdf import pdf_service
from ..services.email import email_service
from ..deps import get_current_user

router = APIRouter(prefix="/timetable", tags=["timetable"])

# Simple JSON-backed status store for generation state
STATUS_FILE = os.path.join(os.path.dirname(os.path.dirname(__file__)), "timetable_status.json")

def _status_read() -> Dict[str, Any]:
    try:
        with open(STATUS_FILE, 'r') as f:
            return json.load(f)
    except FileNotFoundError:
        return {"status": "idle"}
    except Exception:
        return {"status": "idle"}


def _status_write(data: Dict[str, Any]) -> None:
    try:
        with open(STATUS_FILE, 'w') as f:
            json.dump(data, f)
    except Exception:
        # Best-effort status; ignore write failures
        pass


def _precheck_or_400(db: Session) -> None:
    # Ensure rooms exist (lecture rooms only)
    lecture_rooms = db.query(models.Room).filter((models.Room.room_type == None) | (models.Room.room_type == 'lecture')).count()
    if lecture_rooms == 0:
        raise HTTPException(status_code=400, detail="No lecture rooms available. Add rooms with room_type 'lecture' or leave type empty.")
    # Ensure valid schedulable courses exist
    courses = db.query(models.Course).all()
    has_valid = False
    for c in courses:
        if (c.weekly_hours or 0) > 0 and c.groups:
            has_valid = True
            break
    if not has_valid:
        raise HTTPException(status_code=400, detail="No schedulable courses found. Ensure courses have weekly_hours > 0 and at least one group assigned.")

    # Validate time grid configuration
    try:
        st_h, st_m = map(int, settings.day_start.split(':'))
        en_h, en_m = map(int, settings.day_end.split(':'))
        slot = int(settings.slot_minutes)
        start_minutes = st_h * 60 + st_m
        end_minutes = en_h * 60 + en_m
        if start_minutes >= end_minutes:
            raise ValueError('DAY_START must be earlier than DAY_END')
        if slot <= 0:
            raise ValueError('SLOT_MINUTES must be positive')
        slots_count = (end_minutes - start_minutes) // slot
        if slots_count <= 0:
            raise ValueError('Time grid yields zero slots; adjust DAY_START/DAY_END/SLOT_MINUTES')
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid time grid configuration: {e}")

@router.post("/generate")
def generate(req: schemas.GenerateRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # Only coordinator can generate the timetable
    if user.role != 'coordinator':
        raise HTTPException(status_code=403, detail="Only coordinator can generate the timetable")

    # Prevent concurrent runs
    cur = _status_read()
    if cur.get("status") == "running":
        return JSONResponse(status_code=202, content={"message": "Generation already running", "status": cur})

    # Defensive prechecks
    _precheck_or_400(db)

    # Create a version record and start background job
    version = crud.create_version(db, name=req.version_name)

    def job(version_id: int):
        _status_write({"status": "running", "progress": 1, "version_id": version_id, "started_at": datetime.now().isoformat()})
        s = SessionLocal()
        try:
            v = s.query(models.Version).filter(models.Version.id == version_id).first()
            if not v:
                _status_write({"status": "failed", "error": f"Version {version_id} not found", "version_id": version_id})
                return
            try:
                events = generate_timetable(s, v)
                _ = len(events)  # force materialization, avoid unused var
                _status_write({
                    "status": "completed",
                    "progress": 100,
                    "version_id": version_id,
                    "completed_at": datetime.now().isoformat(),
                })
            except Exception as e:
                _status_write({"status": "failed", "error": str(e), "version_id": version_id, "failed_at": datetime.now().isoformat()})
        finally:
            s.close()

    background_tasks.add_task(job, version.id)
    return JSONResponse(status_code=202, content={"message": "Generation started", "version_id": version.id})

@router.get("/status")
def get_status():
    return _status_read()

@router.get("/progress")
def get_progress():
    st = _status_read()
    return {"progress": st.get("progress")}

@router.get("/validation")
def get_validation(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # Aggregate simple validation: check basic data integrity; align with frontend expectations
    issues: List[Dict[str, Any]] = []
    lecture_rooms = db.query(models.Room).filter((models.Room.room_type == None) | (models.Room.room_type == 'lecture')).count()
    if lecture_rooms == 0:
        issues.append({"id": "no_rooms", "severity": "error", "message": "No lecture rooms available."})
    for c in db.query(models.Course).all():
        if (c.weekly_hours or 0) <= 0:
            issues.append({"id": f"c_{c.id}_hours", "severity": "error", "message": f"Course {c.code} has invalid weekly hours"})
        if not c.groups:
            issues.append({"id": f"c_{c.id}_groups", "severity": "error", "message": f"Course {c.code} has no groups assigned"})
        if not c.lecturers:
            issues.append({"id": f"c_{c.id}_lecturers", "severity": "warning", "message": f"Course {c.code} has no lecturers assigned (will use placeholder)"})
    return issues

@router.get("/events", response_model=List[schemas.TimetableEvent])
def list_events(
    version_id: Optional[int] = None,
    group_id: Optional[int] = None,
    lecturer_id: Optional[int] = None,
    room_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    if version_id is None:
        v = crud.get_latest_version(db)
        if not v:
            return []
        version_id = v.id
    q = db.query(models.TimetableEvent).filter(models.TimetableEvent.version_id == version_id)
    if group_id:
        q = q.filter(models.TimetableEvent.group_id == group_id)
    if lecturer_id:
        q = q.filter(models.TimetableEvent.lecturer_id == lecturer_id)
    if room_id:
        q = q.filter(models.TimetableEvent.room_id == room_id)
    return q.all()

@router.get("/department/{code}", response_model=List[schemas.TimetableEvent])
def get_department_timetable(code: str, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """
    Return events for the latest generated version filtered by department code.
    HODs can view only after a timetable has been generated; otherwise return 400.
    Coordinators can always view.
    """
    v = crud.get_latest_version(db)
    if not v:
        raise HTTPException(status_code=400, detail="Timetable has not been generated yet")
    # Filter events where the group's department or course department matches code
    q = db.query(models.TimetableEvent).filter(models.TimetableEvent.version_id == v.id)
    # Join group and course for department filter
    q = q.join(models.StudentGroup, models.StudentGroup.id == models.TimetableEvent.group_id, isouter=True)
    q = q.join(models.Course, models.Course.id == models.TimetableEvent.course_id, isouter=True)
    q = q.filter((models.StudentGroup.department == code.upper()) | (models.Course.department == code.upper()))
    return q.all()

@router.post("/events", response_model=schemas.TimetableEvent)
def add_event(data: schemas.TimetableEventCreate, db: Session = Depends(get_db)):
    # Pre-check conflicts
    ev = models.TimetableEvent(**data.dict())
    # attach relationships for validation
    ev.room = db.query(models.Room).get(ev.room_id)
    ev.group = db.query(models.StudentGroup).get(ev.group_id)
    ev.lecturer = db.query(models.Lecturer).get(ev.lecturer_id)
    ev.course = db.query(models.Course).get(ev.course_id)
    errors = check_conflicts(db, ev)
    if errors:
        raise HTTPException(status_code=400, detail=errors)

    created = crud.add_event(db, data)
    return created


@router.post("/publish/{version_id}")
async def publish_timetable(
    version_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """
    Publish the timetable by generating and emailing individual schedules to lecturers
    """
    try:
        # Get all events for this version
        version = db.query(models.Version).filter(models.Version.id == version_id).first()
        if not version:
            raise HTTPException(status_code=404, detail="Version not found")

        # Get all lecturers with events in this version
        lecturers = db.query(models.Lecturer).join(
            models.TimetableEvent,
            models.TimetableEvent.lecturer_id == models.Lecturer.id
        ).filter(
            models.TimetableEvent.version_id == version_id
        ).distinct().all()

        sent_count = 0
        skipped_count = 0
        error_messages = []

        for lecturer in lecturers:
            try:
                if not lecturer.email:
                    error_messages.append(
                        f"Lecturer {lecturer.name} (ID: {lecturer.id}) has no email address yet. Please have HOD set email address before publishing."
                    )
                    skipped_count += 1
                    continue

                # Get events for this lecturer
                events = db.query(models.TimetableEvent).filter(
                    models.TimetableEvent.version_id == version_id,
                    models.TimetableEvent.lecturer_id == lecturer.id
                ).all()

                if not events:
                    error_messages.append(
                        f"No events found for lecturer {lecturer.name} (ID: {lecturer.id})"
                    )
                    skipped_count += 1
                    continue

                # Generate PDF
                pdf_bytes = pdf_service.generate_timetable_pdf(events, lecturer.name)

                # Send email in background
                background_tasks.add_task(
                    email_service.send_timetable,
                    recipient_email=lecturer.email,
                    lecturer_name=lecturer.name,
                    timetable_pdf=pdf_bytes
                )
                sent_count += 1

            except Exception as e:
                error_msg = f"Error processing lecturer {lecturer.name} (ID: {lecturer.id}): {str(e)}"
                error_messages.append(error_msg)
                skipped_count += 1

        return JSONResponse(
            status_code=200,
            content={
                "message": "Timetable publishing in progress",
                "details": {
                    "total_lecturers": len(lecturers),
                    "sent": sent_count,
                    "skipped": skipped_count,
                    "errors": error_messages
                },
                "version": version_id
            }
        )

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to publish timetable: {str(e)}"
        )

@router.post("/events/{event_id}/move", response_model=schemas.TimetableEvent)
def move_event(event_id: int, req: schemas.MoveEventRequest, db: Session = Depends(get_db)):
    ev = db.query(models.TimetableEvent).get(event_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    ev.day = req.day
    ev.start = req.start
    ev.end = req.end
    ev.room_id = req.room_id

    errors = check_conflicts(db, ev)
    if errors:
        raise HTTPException(status_code=400, detail=errors)

    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev
