import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
} from '@mui/material';
import { Delete as DeleteIcon, Add as AddIcon } from '@mui/icons-material';
import { DashboardLayout } from '../../components/DashboardLayout';
import { BulkUserImport } from '../../components/bulk/BulkUserImport';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiService } from '../../services/apiService';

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

interface User {
  id: number;
  username: string;
  role: string;
  department?: string;
  is_active: boolean;
}

export const UserManagementPage: React.FC = () => {
  const [tabValue, setTabValue] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'hod', department: '' });
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  const { data: users = [], isLoading } = useQuery<User[]>({
    queryKey: ['users'],
    queryFn: () => apiService.users.getAll(),
  });

  const createMutation = useMutation({
    mutationFn: (data: { username: string; password: string; role: string; department?: string | null }) =>
      apiService.users.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setDialogOpen(false);
      setNewUser({ username: '', password: '', role: 'hod', department: '' });
      setError('');
    },
    onError: (err: any) => {
      setError(err.response?.data?.detail || err.message || 'Failed to create user');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiService.users.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const handleCreateUser = () => {
    if (!newUser.username || !newUser.password) {
      setError('Username and password are required');
      return;
    }
    if (newUser.role !== 'coordinator' && !newUser.department) {
      setError('Department is required for non-coordinator roles');
      return;
    }
    createMutation.mutate({
      username: newUser.username,
      password: newUser.password,
      role: newUser.role,
      department: newUser.role === 'coordinator' ? null : newUser.department.toUpperCase(),
    });
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'coordinator': return 'primary';
      case 'hod': return 'secondary';
      case 'delegate': return 'default';
      default: return 'default';
    }
  };

  return (
    <DashboardLayout title="User Management">
      <Box sx={{ maxWidth: 1200, mx: 'auto', p: 2 }}>
        <Paper sx={{ mb: 2 }}>
          <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
            <Tabs
              value={tabValue}
              onChange={(_, newValue) => setTabValue(newValue)}
              aria-label="user management tabs"
            >
              <Tab label="All Users" id="tab-0" aria-controls="tabpanel-0" />
              <Tab label="Bulk Import Users" id="tab-1" aria-controls="tabpanel-1" />
            </Tabs>
          </Box>

          <TabPanel value={tabValue} index={0}>
            <Box sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                <Typography variant="h6">System Users</Typography>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => setDialogOpen(true)}
                >
                  Add User
                </Button>
              </Box>

              {isLoading ? (
                <Typography>Loading users...</Typography>
              ) : (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Username</TableCell>
                        <TableCell>Role</TableCell>
                        <TableCell>Department</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {users.map((user) => (
                        <TableRow key={user.id}>
                          <TableCell>{user.username}</TableCell>
                          <TableCell>
                            <Chip
                              label={user.role}
                              color={getRoleColor(user.role)}
                              size="small"
                            />
                          </TableCell>
                          <TableCell>{user.department || '-'}</TableCell>
                          <TableCell>
                            <Chip
                              label={user.is_active ? 'Active' : 'Inactive'}
                              color={user.is_active ? 'success' : 'default'}
                              size="small"
                            />
                          </TableCell>
                          <TableCell>
                            <IconButton
                              color="error"
                              onClick={() => {
                                if (window.confirm(`Delete user ${user.username}?`)) {
                                  deleteMutation.mutate(user.id);
                                }
                              }}
                            >
                              <DeleteIcon />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          </TabPanel>

          <TabPanel value={tabValue} index={1}>
            <Box sx={{ p: 2 }}>
              <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                Import multiple users from a CSV or Excel file. Download the template for the correct format.
              </Typography>
              <BulkUserImport
                onComplete={() => {
                  queryClient.invalidateQueries({ queryKey: ['users'] });
                }}
              />
            </Box>
          </TabPanel>
        </Paper>

        {/* Tips */}
        <Paper sx={{ p: 2, backgroundColor: '#f5f5f5' }}>
          <Typography variant="h6" gutterBottom>
            User Roles
          </Typography>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            <li><strong>Coordinator:</strong> Full system access, manages all departments, rooms, and global timetable</li>
            <li><strong>HOD (Head of Department):</strong> Manages courses, groups, lecturers within their department</li>
            <li><strong>Delegate:</strong> Limited access within a department (view and basic editing)</li>
          </ul>
        </Paper>
      </Box>

      {/* Add User Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add New User</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <TextField
            autoFocus
            margin="dense"
            label="Username"
            fullWidth
            value={newUser.username}
            onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
            sx={{ mb: 2 }}
          />
          <TextField
            margin="dense"
            label="Password"
            type="password"
            fullWidth
            value={newUser.password}
            onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
            sx={{ mb: 2 }}
          />
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>Role</InputLabel>
            <Select
              value={newUser.role}
              label="Role"
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
            >
              <MenuItem value="coordinator">Coordinator</MenuItem>
              <MenuItem value="hod">HOD</MenuItem>
              <MenuItem value="delegate">Delegate</MenuItem>
            </Select>
          </FormControl>
          {newUser.role !== 'coordinator' && (
            <TextField
              margin="dense"
              label="Department Code"
              fullWidth
              value={newUser.department}
              onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
              placeholder="e.g., CEE, EEE, MEC"
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={handleCreateUser}
            variant="contained"
            disabled={createMutation.isPending}
          >
            Create User
          </Button>
        </DialogActions>
      </Dialog>
    </DashboardLayout>
  );
};
