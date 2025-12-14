import React, { useState } from 'react';
import {
  Box,
  Tabs,
  Tab,
  Paper,
  Typography,
  Stepper,
  Step,
  StepLabel,
  StepContent,
} from '@mui/material';
import { DashboardLayout } from '../../components/DashboardLayout';
import { BulkCourseImport } from '../../components/bulk/BulkCourseImport';
import { BulkVenueImport } from '../../components/bulk/BulkVenueImport';
import { BulkLecturerImport } from '../../components/bulk/BulkLecturerImport';
import { QuickAddMultipleCourses } from '../../components/bulk/QuickAddMultipleCourses';
import { PostImportAssignment } from '../../components/bulk/PostImportAssignment';
import { useAuthStore } from '../../stores/authStore';
import { useQueryClient } from '@tanstack/react-query';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: Readonly<TabPanelProps>) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`tabpanel-${index}`}
      aria-labelledby={`tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ pt: 2 }}>{children}</Box>}
    </div>
  );
}

export const BulkDataEntryPage: React.FC = () => {
  const { user } = useAuthStore();
  const [tabValue, setTabValue] = useState(0);
  const [importedCourses, setImportedCourses] = useState<string[]>([]);
  const [activeStep, setActiveStep] = useState(0);
  const queryClient = useQueryClient();
  const department = user?.department || '';

  const handleImportComplete = (courseCodes?: string[]) => {
    // Refresh course data after import
    queryClient.invalidateQueries({ queryKey: ['courses', department] });
    if (courseCodes) {
      setImportedCourses(courseCodes);
      setActiveStep(1); // Move to assignment step
    }
  };

  const handleAssignmentComplete = () => {
    setImportedCourses([]);
    setActiveStep(0);
    queryClient.invalidateQueries({ queryKey: ['courses', department] });
  };

  return (
    <DashboardLayout title="Bulk Data Entry">
      <Box sx={{ maxWidth: 1200, mx: 'auto', p: 2 }}>
        <Stepper activeStep={activeStep} orientation="vertical">
          {/* Step 1: Import */}
          <Step>
            <StepLabel>Import Courses & Venues (Bulk or Quick Add)</StepLabel>
            <StepContent>
              <Paper sx={{ mb: 2 }}>
                <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                  <Tabs
                    value={tabValue}
                    onChange={(_, newValue) => setTabValue(newValue)}
                    aria-label="bulk data entry options"
                  >
                    <Tab label="Quick Add Multiple Courses" id="tab-0" aria-controls="tabpanel-0" />
                    <Tab label="Bulk Import Courses (CSV)" id="tab-1" aria-controls="tabpanel-1" />
                    <Tab label="Bulk Import Lecturers (CSV)" id="tab-2" aria-controls="tabpanel-2" />
                    {user?.role === 'coordinator' && (
                      <Tab label="Bulk Import Venues (CSV)" id="tab-3" aria-controls="tabpanel-3" />
                    )}
                  </Tabs>
                </Box>

                <TabPanel value={tabValue} index={0}>
                  <Box sx={{ p: 2 }}>
                    <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                      Add multiple courses quickly using an inline table. Fill in course details and save all at once.
                    </Typography>
                    <QuickAddMultipleCourses
                      department={department}
                      onComplete={() => handleImportComplete()}
                    />
                  </Box>
                </TabPanel>

                <TabPanel value={tabValue} index={1}>
                  <Box sx={{ p: 2 }}>
                    <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                      Import multiple courses from CSV/Excel. Download a template for your department or upload a file.
                    </Typography>
                    <BulkCourseImport department={department} onComplete={handleImportComplete} />
                  </Box>
                </TabPanel>

                <TabPanel value={tabValue} index={2}>
                  <Box sx={{ p: 2 }}>
                    <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                      Import multiple lecturers from CSV/Excel. If department is omitted, your department is used.
                    </Typography>
                    <BulkLecturerImport department={department} onComplete={() => {
                      queryClient.invalidateQueries({ queryKey: ['lecturers', department] });
                    }} />
                  </Box>
                </TabPanel>

                {user?.role === 'coordinator' && (
                  <TabPanel value={tabValue} index={3}>
                    <Box sx={{ p: 2 }}>
                      <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                        Import multiple venues from CSV/Excel. Download a template or upload a file with venue details.
                      </Typography>
                      <BulkVenueImport onComplete={() => {
                        queryClient.invalidateQueries({ queryKey: ['venues'] });
                      }} />
                    </Box>
                  </TabPanel>
                )}
              </Paper>

              <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                <Typography variant="body2" color="textSecondary">
                  ℹ️ Tip: After import, proceed to Step 2 to optionally assign groups and lecturers.
                </Typography>
              </Box>
            </StepContent>
          </Step>

          {/* Step 2: Optional Assignment */}
          <Step>
            <StepLabel>Assign Groups & Lecturers (Optional)</StepLabel>
            <StepContent>
              <PostImportAssignment
                department={department}
                importedCourseCodes={importedCourses}
                onComplete={handleAssignmentComplete}
              />
            </StepContent>
          </Step>
        </Stepper>

        {/* Tips Card */}
        {activeStep === 0 && (
          <Paper sx={{ p: 2, backgroundColor: '#f5f5f5', mt: 3 }}>
            <Typography variant="h6" gutterBottom>
              Tips for Data Entry
            </Typography>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              <li><strong>Quick Add Courses:</strong> Best for entering 1-10 courses at a time with full control</li>
              <li><strong>Bulk Import Courses:</strong> Best for entering 10+ courses from a CSV/Excel file</li>
              <li><strong>Bulk Import Venues:</strong> Import all venues (classrooms, labs, seminar rooms) at once from a CSV/Excel file</li>
              <li>Course codes must be unique (e.g., CEE 3311)</li>
              <li>Venue names must be unique (e.g., LT-101, LAB-201)</li>
              <li>Hours should be 1-6 per week</li>
              <li>Lab sessions only count if "Lab?" is checked</li>
              <li>Groups and lecturers can be assigned now or later from the Courses page</li>
            </ul>
          </Paper>
        )}

        {/* Workflow Card */}
        <Paper sx={{ p: 2, backgroundColor: '#e3f2fd', mt: 3 }}>
          <Typography variant="h6" gutterBottom>
            📋 Bulk Data Entry Workflow
          </Typography>
          <ol style={{ margin: 0, paddingLeft: 20 }}>
            <li>
              <strong>Step 1 - Import Data:</strong> Use Quick Add or Bulk CSV/Excel import to create courses and venues
            </li>
            <li>
              <strong>Step 2 - Assign Relations (Optional):</strong> Immediately assign groups and lecturers to courses
            </li>
            <li>
              <strong>Later - Fine-tune in Pages:</strong> Edit, add more relations, or delete courses and venues as needed
            </li>
          </ol>
        </Paper>
      </Box>
    </DashboardLayout>
  );
};
