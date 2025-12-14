from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from ..database import get_db
from .. import crud, schemas, models
from ..deps import get_current_user

router = APIRouter(prefix="/entities", tags=["entities"])

# Rooms
@router.post("/rooms", response_model=schemas.Room)
def create_room(
    data: schemas.RoomCreate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user)
):
    if user.role != 'coordinator':
        raise HTTPException(status_code=403, detail="Only coordinator can create rooms")
    return crud.create_room(db, data)

@router.put("/rooms/{room_id}", response_model=schemas.Room)
def update_room(
    room_id: int,
    data: schemas.RoomCreate,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user)
):
    if user.role != 'coordinator':
        raise HTTPException(status_code=403, detail="Only coordinator can update rooms")
    try:
        return crud.update_room(db, room_id, data)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

@router.delete("/rooms/{room_id}")
def remove_room(
    room_id: int,
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user)
):
    if user.role != 'coordinator':
        raise HTTPException(status_code=403, detail="Only coordinator can delete rooms")
    try:
        crud.delete_room(db, room_id)
        return {"status": "ok"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/rooms", response_model=List[schemas.Room])
def list_rooms(
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user)
):
    return crud.get_rooms(db)

# Groups
@router.post("/groups", response_model=schemas.StudentGroup)
def create_group(data: schemas.StudentGroupCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # HODs can only create groups in their department; coordinators can create in any department
    if user.role == 'hod' and not data.department:
        # If no department specified, assign HOD's department
        data.department = user.department
    elif user.role == 'hod' and data.department and data.department.upper() != (user.department or '').upper():
        raise HTTPException(status_code=403, detail="Cannot create groups outside your department")
    return crud.create_group(db, data)

@router.put("/groups/{group_id}", response_model=schemas.StudentGroup)
def update_group(group_id: int, data: schemas.StudentGroupCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    try:
        # HODs can only edit groups in their department
        if user.role == 'hod':
            existing = db.query(models.StudentGroup).get(group_id)
            if existing and existing.department and existing.department.upper() != (user.department or '').upper():
                raise HTTPException(status_code=403, detail="Cannot edit groups outside your department")
        return crud.update_group(db, group_id, data)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

@router.delete("/groups/{group_id}")
def remove_group(group_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    try:
        # HODs can only delete groups in their department
        if user.role == 'hod':
            existing = db.query(models.StudentGroup).get(group_id)
            if existing and existing.department and existing.department.upper() != (user.department or '').upper():
                raise HTTPException(status_code=403, detail="Cannot delete groups outside your department")
        crud.delete_group(db, group_id)
        return {"status": "ok"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

# Lecturer email update endpoint
@router.patch("/lecturers/{lecturer_id}/email", response_model=schemas.Lecturer)
def update_lecturer_email(
    lecturer_id: int, 
    data: schemas.UpdateLecturerEmail, 
    db: Session = Depends(get_db)
):
    """
    Update a lecturer's email address. This endpoint is specifically for HODs to set or update
    lecturer email addresses. The email must be unique across all lecturers.
    """
    try:
        # Check if email already exists for another lecturer
        existing = db.query(models.Lecturer).filter(
            models.Lecturer.email == data.email,
            models.Lecturer.id != lecturer_id
        ).first()
        if existing:
            raise HTTPException(
                status_code=400,
                detail=f"Email {data.email} is already assigned to another lecturer"
            )

        # Get the lecturer
        lecturer = db.query(models.Lecturer).filter(models.Lecturer.id == lecturer_id).first()
        if not lecturer:
            raise HTTPException(status_code=404, detail="Lecturer not found")

        # Update email
        lecturer.email = data.email
        db.commit()
        db.refresh(lecturer)
        return lecturer
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to update lecturer email: {str(e)}")

@router.get("/groups", response_model=List[schemas.StudentGroup])
def list_groups(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # Coordinators see all; HODs see only their department
    department = None if user.role == 'coordinator' else user.department
    return crud.get_groups(db, department=department)

@router.get("/groups/all", response_model=List[schemas.StudentGroup])
def list_all_groups(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """
    Get all groups across all departments for course assignment purposes.
    Used when creating/editing courses that may be shared across departments.
    """
    return crud.get_groups(db, department=None)

# Lecturers
@router.post("/lecturers", response_model=schemas.Lecturer)
def create_lecturer(data: schemas.LecturerCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # HODs can only create lecturers in their department; coordinators can create in any department
    if user.role == 'hod' and not data.department:
        data.department = user.department
    elif user.role == 'hod' and data.department and data.department.upper() != (user.department or '').upper():
        raise HTTPException(status_code=403, detail="Cannot create lecturers outside your department")
    return crud.create_lecturer(db, data)

@router.post("/lecturers/bulk", response_model=List[schemas.BulkResult])
def bulk_create_lecturers(payload: List[schemas.LecturerCreate], db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    """
    Bulk-create lecturers, returning per-row results. Only name and department are stored.
    Coordinators: department taken from each row; HODs: department forced to HOD's department.
    """
    if not isinstance(payload, list) or not payload:
        raise HTTPException(status_code=400, detail="Payload must be a non-empty list")
    results: List[schemas.BulkResult] = []
    for item in payload:
        try:
            name = (getattr(item, 'name', '') or '').strip()
            if not name:
                results.append(schemas.BulkResult(status='error', name=None, error='Missing name'))
                continue
            if user.role == 'hod':
                dep = (user.department or '').upper() or None
            else:
                dep = ((getattr(item, 'department', None) or '') or '').upper() or None
            if not dep:
                results.append(schemas.BulkResult(status='error', name=name, error='Missing department'))
                continue
            # Persist with minimal fields only
            minimal = schemas.LecturerCreate(name=name, department=dep)
            crud.create_lecturer(db, minimal)
            results.append(schemas.BulkResult(status='success', name=name))
        except Exception as e:
            results.append(schemas.BulkResult(status='error', name=(getattr(item, 'name', None) or None), error=str(e)))
    return results

@router.put("/lecturers/{lecturer_id}", response_model=schemas.Lecturer)
def update_lecturer(lecturer_id: int, data: schemas.LecturerCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    try:
        # HODs can only edit lecturers in their department
        if user.role == 'hod':
            existing = db.query(models.Lecturer).get(lecturer_id)
            if existing and existing.department and existing.department.upper() != (user.department or '').upper():
                raise HTTPException(status_code=403, detail="Cannot edit lecturers outside your department")
        return crud.update_lecturer(db, lecturer_id, data)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

@router.delete("/lecturers/{lecturer_id}")
def remove_lecturer(lecturer_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    try:
        # HODs can only delete lecturers in their department
        if user.role == 'hod':
            existing = db.query(models.Lecturer).get(lecturer_id)
            if existing and existing.department and existing.department.upper() != (user.department or '').upper():
                raise HTTPException(status_code=403, detail="Cannot delete lecturers outside your department")
        crud.delete_lecturer(db, lecturer_id)
        return {"status": "ok"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/lecturers", response_model=List[schemas.Lecturer])
def list_lecturers(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # Coordinators see all; HODs see only their department
    department = None if user.role == 'coordinator' else user.department
    return crud.get_lecturers(db, department=department)

def _as_course_out(obj: models.Course) -> schemas.CourseOut:
    return schemas.CourseOut(
        id=obj.id,
        code=obj.code,
        name=obj.name,
        weekly_hours=obj.weekly_hours,
        session_minutes=obj.session_minutes,
        requirements=obj.requirements,
        is_project=obj.is_project,
        has_lab=obj.has_lab,
        lab_weekly_sessions=obj.lab_weekly_sessions,
        lab_session_minutes=obj.lab_session_minutes,
        lab_requirements=obj.lab_requirements,
        lecturer_ids=[l.id for l in (obj.lecturers or [])],
        group_ids=[g.id for g in (obj.groups or [])],
    )

# Courses
@router.post("/courses", response_model=schemas.CourseOut)
def create_course(data: schemas.CourseCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # HODs can only create courses in their department; coordinators can create in any department
    if user.role == 'hod' and not data.department:
        data.department = user.department
    elif user.role == 'hod' and data.department and data.department.upper() != (user.department or '').upper():
        raise HTTPException(status_code=403, detail="Cannot create courses outside your department")
    try:
        obj = crud.create_course(db, data)
        return _as_course_out(obj)
    except ValueError as e:
        # Surface known errors (e.g., duplicate code) as 400
        raise HTTPException(status_code=400, detail=str(e))

@router.put("/courses/{course_id}", response_model=schemas.CourseOut)
def update_course(course_id: int, data: schemas.CourseCreate, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    try:
        # HODs can only edit courses in their department
        if user.role == 'hod':
            existing = db.query(models.Course).get(course_id)
            if existing and existing.department and existing.department.upper() != (user.department or '').upper():
                raise HTTPException(status_code=403, detail="Cannot edit courses outside your department")
        obj = crud.update_course(db, course_id, data)
        return _as_course_out(obj)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

@router.delete("/courses/{course_id}")
def remove_course(course_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    try:
        # HODs can only delete courses in their department
        if user.role == 'hod':
            existing = db.query(models.Course).get(course_id)
            if existing and existing.department and existing.department.upper() != (user.department or '').upper():
                raise HTTPException(status_code=403, detail="Cannot delete courses outside your department")
        crud.delete_course(db, course_id)
        return {"status": "ok"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/courses", response_model=List[schemas.CourseOut])
def list_courses(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    # Coordinators see all; HODs see only their department
    department = None if user.role == 'coordinator' else user.department
    return [_as_course_out(c) for c in crud.get_courses(db, department=department)]
