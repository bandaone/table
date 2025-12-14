import React, { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Alert,
  CircularProgress,
} from '@mui/material';
import { Edit as EditIcon, Check as CheckIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '../../services/apiService';
import { Group, Lecturer } from '../../types';

interface CourseAssignment {
  course_id: number;
  course_code: string;
  course_name: string;
  groups: number[];
  lecturers: number[];
  status: 'pending' | 'assigned' | 'error';
  error?: string;
}

export const PostImportAssignment: React.FC<{
  department: string;
  importedCourseCodes: string[];
  onComplete?: () => void;
}> = ({ department, importedCourseCodes, onComplete }) => {
  const [assignments, setAssignments] = useState<CourseAssignment[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  // Fetch newly imported courses
  const { data: allCourses = [] } = useQuery({
    queryKey: ['courses', department],
    queryFn: () => apiService.courses.getAll(),
  });

  // Fetch available groups for this department
  const { data: groups = [] } = useQuery({
    queryKey: ['groups', department],
    queryFn: () => apiService.groups.getAll(),
  });

  // Fetch available lecturers for this department
  const { data: lecturers = [] } = useQuery({
    queryKey: ['lecturers', department],
    queryFn: () => apiService.lecturers.getAll(),
  });

  // Initialize assignments for imported courses
  React.useEffect(() => {
    const newAssignments = importedCourseCodes
      .map(code => {
        const course = allCourses.find(
          c => (c as any).code?.toUpperCase() === code.toUpperCase() || 
               (c as any).course_code?.toUpperCase() === code.toUpperCase()
        ) as any;
        if (course) {
          return {
            course_id: course.id,
            course_code: course.code || course.course_code,
            course_name: course.name || course.course_title,
            groups: [],
            lecturers: [],
            status: 'pending' as const,
          };
        }
        return null;
      })
      .filter((a) => a !== null) as CourseAssignment[];

    setAssignments(newAssignments);
  }, [importedCourseCodes, allCourses]);

  const handleAssignmentChange = (courseId: number, field: 'groups' | 'lecturers', value: number[]) => {
    setAssignments(
      assignments.map(a =>
        a.course_id === courseId ? { ...a, [field]: value } : a
      )
    );
  };

  const saveAssignment = async (courseId: number) => {
    try {
      setLoading(true);
      const assignment = assignments.find(a => a.course_id === courseId);
      if (!assignment) return;

      const updateData: any = {};
      if (assignment.groups.length > 0) updateData.group_ids = assignment.groups;
      if (assignment.lecturers.length > 0) updateData.lecturer_ids = assignment.lecturers;

      await apiService.courses.update(courseId, updateData);

      setAssignments(
        assignments.map(a =>
          a.course_id === courseId
            ? { ...a, status: 'assigned' }
            : a
        )
      );
      setEditingId(null);
    } catch (error: any) {
      setAssignments(
        assignments.map(a =>
          a.course_id === courseId
            ? {
              ...a,
              status: 'error',
              error: error.response?.data?.detail || error.message,
            }
            : a
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const assignedCount = assignments.filter(a => a.status === 'assigned').length;
  const errorCount = assignments.filter(a => a.status === 'error').length;

  return (
    <Box sx={{ mt: 4 }}>
      <Card>
        <CardContent>
          <Typography variant="h5" gutterBottom>
            Step 2: Assign Groups & Lecturers (Optional)
          </Typography>

          {assignments.length === 0 ? (
            <Alert severity="info">
              No imported courses found. Please complete the bulk import first.
            </Alert>
          ) : (
            <>
              <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                Assign groups and lecturers to your newly created courses. Skip this step to assign them later
                from the Courses page.
              </Typography>

              <List sx={{ mb: 2 }}>
                {assignments.map((assignment) => (
                  <ListItem key={assignment.course_id} sx={{ border: '1px solid #e0e0e0', mb: 1, borderRadius: 1 }}>
                    <ListItemText
                      primary={`${assignment.course_code}: ${assignment.course_name}`}
                      secondary={
                        <>
                          {assignment.status === 'assigned' && (
                            <span style={{ color: 'green' }}>
                              ✓ Groups: {assignment.groups.length} | Lecturers: {assignment.lecturers.length}
                            </span>
                          )}
                          {assignment.status === 'pending' && (
                            <span style={{ color: 'orange' }}>Not assigned yet</span>
                          )}
                          {assignment.status === 'error' && (
                            <span style={{ color: 'red' }}>Error: {assignment.error}</span>
                          )}
                        </>
                      }
                    />
                    <ListItemSecondaryAction>
                      <IconButton
                        edge="end"
                        onClick={() => setEditingId(assignment.course_id)}
                        disabled={loading}
                      >
                        {assignment.status === 'assigned' ? (
                          <CheckIcon color="success" />
                        ) : (
                          <EditIcon />
                        )}
                      </IconButton>
                    </ListItemSecondaryAction>
                  </ListItem>
                ))}
              </List>

              <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                <Chip label={`Assigned: ${assignedCount}`} color="success" />
                <Chip label={`Pending: ${assignments.filter(a => a.status === 'pending').length}`} />
                {errorCount > 0 && <Chip label={`Errors: ${errorCount}`} color="error" />}
              </Box>

              <Alert severity="info">
                💡 Tip: You can also assign groups and lecturers later from the Courses page. This step is optional.
              </Alert>

              <Button
                variant="contained"
                fullWidth
                sx={{ mt: 2 }}
                onClick={onComplete}
              >
                Done with Bulk Import
              </Button>

              {/* Assignment Dialog */}
              {editingId && (
                <AssignmentDialog
                  assignment={assignments.find(a => a.course_id === editingId)!}
                  groups={groups}
                  lecturers={lecturers}
                  open={editingId !== null}
                  onClose={() => setEditingId(null)}
                  onSave={(groupIds, lecturerIds) => {
                    handleAssignmentChange(editingId, 'groups', groupIds);
                    handleAssignmentChange(editingId, 'lecturers', lecturerIds);
                    saveAssignment(editingId);
                  }}
                  loading={loading}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
    </Box>
  );
};

interface AssignmentDialogProps {
  assignment: CourseAssignment;
  groups: Group[];
  lecturers: Lecturer[];
  open: boolean;
  loading: boolean;
  onClose: () => void;
  onSave: (groupIds: number[], lecturerIds: number[]) => void;
}

const AssignmentDialog: React.FC<AssignmentDialogProps> = ({
  assignment,
  groups,
  lecturers,
  open,
  loading,
  onClose,
  onSave,
}) => {
  const [selectedGroups, setSelectedGroups] = React.useState<number[]>(assignment.groups);
  const [selectedLecturers, setSelectedLecturers] = React.useState<number[]>(assignment.lecturers);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Assign Groups & Lecturers - {assignment.course_code}</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <FormControl fullWidth>
            <InputLabel>Select Groups</InputLabel>
            <Select
              multiple
              value={selectedGroups}
              onChange={(e) => setSelectedGroups(typeof e.target.value === 'string' ? [] : e.target.value)}
              label="Select Groups"
              renderValue={(selected) =>
                selected.length === 0
                  ? 'None'
                  : selected
                    .map(id => groups.find(g => g.id === id)?.name || `Group ${id}`)
                    .join(', ')
              }
            >
              {groups.map((group) => (
                <MenuItem key={group.id} value={group.id}>
                  {group.name} (Year {(group as any).year || '?'}, Size: {(group as any).size})
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl fullWidth>
            <InputLabel>Select Lecturers</InputLabel>
            <Select
              multiple
              value={selectedLecturers}
              onChange={(e) => setSelectedLecturers(typeof e.target.value === 'string' ? [] : e.target.value)}
              label="Select Lecturers"
              renderValue={(selected) =>
                selected.length === 0
                  ? 'None'
                  : selected
                    .map(id => lecturers.find(l => l.id === id)?.name || `Lecturer ${id}`)
                    .join(', ')
              }
            >
              {lecturers.map((lecturer) => (
                <MenuItem key={lecturer.id} value={lecturer.id}>
                  {lecturer.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Typography variant="body2" color="textSecondary">
            Note: You can assign multiple groups and lecturers to a single course.
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={() => onSave(selectedGroups, selectedLecturers)}
          variant="contained"
          disabled={loading}
        >
          {loading ? <CircularProgress size={24} /> : 'Save Assignment'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
