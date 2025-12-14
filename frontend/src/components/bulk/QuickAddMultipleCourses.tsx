import React, { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  TextField,
  Typography,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Checkbox,
  Alert,
  CircularProgress,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { apiService } from '../../services/apiService';

interface QuickCourse {
  id: string;
  code: string;
  title: string;
  hours: number;
  has_lab: boolean;
  lab_sessions: number;
}

interface SaveResult {
  id: string;
  status: 'success' | 'error';
  message?: string;
}

export const QuickAddMultipleCourses: React.FC<{ department: string; onComplete?: (courseCodes: string[]) => void }> = ({
  department,
  onComplete,
}) => {
  const [courses, setCourses] = useState<QuickCourse[]>([
    { id: '1', code: '', title: '', hours: 3, has_lab: false, lab_sessions: 0 },
  ]);

  const [results, setResults] = useState<SaveResult[]>([]);
  const [loading, setLoading] = useState(false);

  const addCourse = () => {
    const newId = Math.max(0, ...courses.map(c => parseInt(c.id) || 0)) + 1;
    setCourses([
      ...courses,
      { id: newId.toString(), code: '', title: '', hours: 3, has_lab: false, lab_sessions: 0 },
    ]);
  };

  const removeCourse = (id: string) => {
    setCourses(courses.filter(c => c.id !== id));
  };

  const updateCourse = (id: string, field: keyof QuickCourse, value: any) => {
    setCourses(
      courses.map(c =>
        c.id === id ? { ...c, [field]: value } : c
      )
    );
  };

  const saveAll = async () => {
    try {
      setLoading(true);
      setResults([]);

      const saveResults: SaveResult[] = [];
      const validCourses = courses.filter(c => c.code && c.title);

      if (validCourses.length === 0) {
        alert('Please fill in at least Course Code and Title for each course');
        return;
      }

      for (const course of validCourses) {
        try {
          await apiService.courses.create({
            code: course.code,
            name: course.title,
            weekly_hours: course.hours,
            session_minutes: 60,
            has_lab: course.has_lab,
            lab_weekly_sessions: course.lab_sessions,
            lab_session_minutes: 180,
            department,
            group_ids: [],
            lecturer_ids: [],
          } as any);

          saveResults.push({
            id: course.id,
            status: 'success',
            message: 'Created successfully',
          });
        } catch (err: any) {
          saveResults.push({
            id: course.id,
            status: 'error',
            message: err.response?.data?.detail || err.message,
          });
        }
      }

      setResults(saveResults);
      if (saveResults.every(r => r.status === 'success')) {
        alert(`Successfully created ${saveResults.length} courses!`);
        const courseCodes = courses.map(c => c.code).filter(Boolean);
        setCourses([
          { id: '1', code: '', title: '', hours: 3, has_lab: false, lab_sessions: 0 },
        ]);
        if (onComplete) {
          onComplete(courseCodes);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const successCount = results.filter(r => r.status === 'success').length;
  const errorCount = results.filter(r => r.status === 'error').length;

  return (
    <Box sx={{ p: 3 }}>
      <Card>
        <CardContent>
          <Typography variant="h5" gutterBottom>
            Quick Add Multiple Courses - {department}
          </Typography>

          <Box sx={{ overflowX: 'auto', mb: 2 }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ backgroundColor: '#f5f5f5' }}>
                  <TableCell width="120">Course Code</TableCell>
                  <TableCell>Course Title</TableCell>
                  <TableCell width="100">Hours</TableCell>
                  <TableCell width="80">Lab?</TableCell>
                  <TableCell width="120">Lab Sessions</TableCell>
                  <TableCell width="50">Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {courses.map((course) => {
                  const result = results.find(r => r.id === course.id);
                  return (
                    <TableRow key={course.id} sx={{ 
                      backgroundColor: result 
                        ? result.status === 'success' ? '#e8f5e9' : '#ffebee'
                        : 'inherit'
                    }}>
                      <TableCell>
                        <TextField
                          size="small"
                          value={course.code}
                          onChange={(e) => updateCourse(course.id, 'code', e.target.value.toUpperCase())}
                          placeholder="e.g., CEE 3311"
                          fullWidth
                          disabled={loading}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          value={course.title}
                          onChange={(e) => updateCourse(course.id, 'title', e.target.value)}
                          placeholder="Course Title"
                          fullWidth
                          disabled={loading}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          value={course.hours}
                          onChange={(e) => updateCourse(course.id, 'hours', parseInt(e.target.value) || 0)}
                          inputProps={{ min: 0, max: 6 }}
                          fullWidth
                          disabled={loading}
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Checkbox
                          checked={course.has_lab}
                          onChange={(e) => updateCourse(course.id, 'has_lab', e.target.checked)}
                          disabled={loading}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          value={course.lab_sessions}
                          onChange={(e) => updateCourse(course.id, 'lab_sessions', parseInt(e.target.value) || 0)}
                          inputProps={{ min: 0, max: 4 }}
                          disabled={!course.has_lab || loading}
                          fullWidth
                        />
                      </TableCell>
                      <TableCell align="center">
                        <IconButton
                          size="small"
                          onClick={() => removeCourse(course.id)}
                          disabled={loading}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>

          <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
            <Button
              startIcon={<AddIcon />}
              onClick={addCourse}
              disabled={loading}
            >
              Add Another Course
            </Button>
            <Button
              variant="contained"
              onClick={saveAll}
              disabled={loading}
            >
              {loading ? <CircularProgress size={24} /> : 'Save All Courses'}
            </Button>
          </Box>

          {results.length > 0 && (
            <Alert severity={errorCount === 0 ? 'success' : 'warning'}>
              Created: {successCount} | Failed: {errorCount}
            </Alert>
          )}

          {results.length > 0 && errorCount > 0 && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" color="error">Errors:</Typography>
              {results
                .filter(r => r.status === 'error')
                .map((result, idx) => (
                  <Typography key={idx} variant="caption" display="block" color="error">
                    • {courses.find(c => c.id === result.id)?.code}: {result.message}
                  </Typography>
                ))}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
};
