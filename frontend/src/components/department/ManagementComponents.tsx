import React, { useState } from 'react';
import {
  Button,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  IconButton,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Typography,
} from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiService } from '../../services/apiService';
import { Course, Group, Lecturer } from '../../types';
import { CourseInput, GroupInput, LecturerInput } from '../../types/dialog';
import { CourseDialog } from '../dialogs/CourseDialog';
import { GroupDialog } from '../dialogs/GroupDialog';
import { LecturerDialog } from '../dialogs/LecturerDialog';

import {
  Add as AddIcon,
  Edit as EditIcon,
  ExpandMore as ExpandMoreIcon,
} from '@mui/icons-material';

// Course Management Component
const CourseManagement: React.FC<{ courses: Course[]; department: string }> = ({ courses, department }) => {
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: lecturers = [] } = useQuery({
    queryKey: ['lecturers', department],
    queryFn: () => apiService.lecturers.getAll(),
    enabled: true,
    initialData: [],
  });

  const { data: groups = [] } = useQuery({
    queryKey: ['groups', 'all'],
    queryFn: () => apiService.groups.getAllForCourses(),
    enabled: true,
    initialData: [],
  });

  const handleSave = async (courseData: CourseInput) => {
    try {
      // Normalize payload to backend CourseCreate schema
      const groupIds = Array.isArray(courseData.groups) ? (courseData.groups as number[]) : [];
      const lecturerIds = Array.isArray(courseData.lecturers) ? (courseData.lecturers as number[]) : [];
      const req = (courseData as any).requirements || {};
      const requirements = req ? {
        furniture_type: req.room_type ?? undefined,
        equipment: Array.isArray(req.equipment) ? req.equipment : [],
      } : undefined;

      const payload: any = {
        code: courseData.code,
        name: courseData.name,
        weekly_hours: (courseData as any).weekly_hours ?? 0,
        session_minutes: 60,
        requirements,
        is_project: (courseData as any).is_project ?? false,
        has_lab: (courseData as any).has_lab ?? false,
        lab_weekly_sessions: (courseData as any).lab_weekly_hours ?? 0,
        lab_session_minutes: 180,
        group_ids: groupIds,
        lecturer_ids: lecturerIds,
        department,
      };

      if (selectedCourse?.id) {
        await apiService.courses.update(selectedCourse.id, payload);
      } else {
        await apiService.courses.create(payload as Course);
      }
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ['courses', department] });
    } catch (error) {
      console.error('Failed to save course:', error);
    }
  };

  return (
    <Accordion defaultExpanded>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography variant="h6">Course Management</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Button
          startIcon={<AddIcon />}
          variant="contained"
          onClick={() => {
            setSelectedCourse(null);
            setDialogOpen(true);
          }}
        >
          Add Course
        </Button>
        <List>
          {courses.map((course) => {
            const hours = ((course as any).weekly_hours ?? (course as any).weeklyHours) || 0;
            const hasLab = ((course as any).has_lab ?? (course as any).hasLab) ? 'Yes' : 'No';
            const lecIds: number[] = (course as any).lecturers ?? (course as any).lecturerIds ?? (course as any).lecturer_ids ?? [];
            const grpIds: number[] = (course as any).groups ?? (course as any).groupIds ?? (course as any).group_ids ?? [];
            const lecNames = Array.isArray(lecIds) && lecIds.length
              ? lecIds.map(id => lecturers.find(l => l.id === id)?.name || `#${id}`).join(', ')
              : 'None';
            const grpNames = Array.isArray(grpIds) && grpIds.length
              ? grpIds.map(id => groups.find(g => g.id === id)?.name || `#${id}`).join(', ')
              : 'None';
            const secondaryText = `Hours: ${hours} | Lab: ${hasLab} | Lecturers: ${lecNames} | Groups: ${grpNames}`;
            return (
              <ListItem key={course.id}>
                <ListItemText
                  primary={`${(course as any).code} - ${(course as any).name}`}
                  secondary={secondaryText}
                />
                <ListItemSecondaryAction>
                  <IconButton onClick={() => {
                    setSelectedCourse(course);
                    setDialogOpen(true);
                  }}>
                    <EditIcon />
                  </IconButton>
                </ListItemSecondaryAction>
              </ListItem>
            );
          })}
        </List>
        {dialogOpen && (
          <CourseDialog
            open={dialogOpen}
            onClose={() => setDialogOpen(false)}
            course={selectedCourse}
            onSave={handleSave}
            department={department}
            lecturers={lecturers}
            groups={groups}
          />
        )}
      </AccordionDetails>
    </Accordion>
  );
};

// Group Management Component
const GroupManagement: React.FC<{ groups: Group[]; department: string }> = ({ groups, department }) => {
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const queryClient = useQueryClient();

  const handleSave = async (groupData: GroupInput) => {
    try {
      // Normalize payload to backend schema: StudentGroupCreate expects `size` (not capacity)
      const payload: any = {
        name: groupData.name,
        size: (groupData as any).capacity, // map UI capacity -> backend size
        department: groupData.department ?? department,
      };

      if (selectedGroup?.id) {
        await apiService.groups.update(selectedGroup.id, payload);
      } else {
        await apiService.groups.create(payload);
      }
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ['groups', department] });
    } catch (error) {
      console.error('Failed to save group:', error);
    }
  };

  return (
    <Accordion>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography variant="h6">Group Management</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Button
          startIcon={<AddIcon />}
          variant="contained"
          onClick={() => {
            setSelectedGroup(null);
            setDialogOpen(true);
          }}
        >
          Add Group
        </Button>
        <List>
          {groups.map((group) => (
            <ListItem key={group.id}>
              <ListItemText
                primary={(group as any).name}
                secondary={`Capacity: ${((group as any).capacity ?? (group as any).size) || 0}`}
              />
              <ListItemSecondaryAction>
                <IconButton onClick={() => {
                  setSelectedGroup(group);
                  setDialogOpen(true);
                }}>
                  <EditIcon />
                </IconButton>
              </ListItemSecondaryAction>
            </ListItem>
          ))}
        </List>
        {dialogOpen && (
          <GroupDialog
            open={dialogOpen}
            onClose={() => setDialogOpen(false)}
            group={selectedGroup}
            onSave={handleSave}
            department={department}
          />
        )}
      </AccordionDetails>
    </Accordion>
  );
};

// Lecturer Management Component
const LecturerManagement: React.FC<{ lecturers: Lecturer[]; department: string }> = ({ lecturers, department }) => {
  const [selectedLecturer, setSelectedLecturer] = useState<Lecturer | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const queryClient = useQueryClient();

  const handleSave = async (lecturerData: LecturerInput) => {
    try {
      // Sanitize and normalize payload for backend (FastAPI expects snake_case where applicable)
      const rawEmail = (lecturerData.email ?? '').trim();
      const emailPattern = /\S+@\S+\.\S+/;
      const email = rawEmail && emailPattern.test(rawEmail) ? rawEmail : undefined;

      const payload: any = {
        name: lecturerData.name,
        department: lecturerData.department ?? department,
      };

      if (email) payload.email = email; // Only include if valid
      if (lecturerData.availability) payload.availability = lecturerData.availability;

      if (selectedLecturer?.id) {
        await apiService.lecturers.update(selectedLecturer.id, payload);
      } else {
        await apiService.lecturers.create(payload);
      }
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ['lecturers', department] });
    } catch (error) {
      console.error('Failed to save lecturer:', error);
    }
  };

  return (
    <Accordion>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography variant="h6">Lecturer Management</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Button
          startIcon={<AddIcon />}
          variant="contained"
          onClick={() => {
            setSelectedLecturer(null);
            setDialogOpen(true);
          }}
        >
          Add Lecturer
        </Button>
        <List>
          {lecturers.map((lecturer) => (
            <ListItem key={lecturer.id}>
              <ListItemText
                primary={lecturer.name}
                secondary={lecturer.email}
              />
              <ListItemSecondaryAction>
                <IconButton onClick={() => {
                  setSelectedLecturer(lecturer);
                  setDialogOpen(true);
                }}>
                  <EditIcon />
                </IconButton>
              </ListItemSecondaryAction>
            </ListItem>
          ))}
        </List>
        {dialogOpen && (
          <LecturerDialog
            open={dialogOpen}
            onClose={() => setDialogOpen(false)}
            lecturer={selectedLecturer}
            onSave={handleSave}
            department={department}
          />
        )}
      </AccordionDetails>
    </Accordion>
  );
};

export { CourseManagement, GroupManagement, LecturerManagement };
