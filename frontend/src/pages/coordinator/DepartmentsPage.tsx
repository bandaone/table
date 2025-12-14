import React from 'react';
import { DashboardLayout } from '../../components/DashboardLayout';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '../../services/apiService';
import { Department } from '../../types';
import { Box, Paper, Typography, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import { DEPARTMENT_NAMES } from '../../utils/departments';

export const DepartmentsPage: React.FC = () => {
  const { data: departments = [] } = useQuery<Department[]>({
    queryKey: ['departments'],
    queryFn: () => apiService.departments.getAll(),
  });

  const list = departments || [];

  return (
    <DashboardLayout title="Departments">
      <Box>
        <Paper sx={{ p: 2 }}>
          <Typography variant="h6" gutterBottom>
            All Departments
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Code</TableCell>
                <TableCell>Name</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((d) => {
                const code = (d.code || '').toUpperCase();
                const name = DEPARTMENT_NAMES[code] || d.name || code;
                return (
                  <TableRow key={code}>
                    <TableCell>{code}</TableCell>
                    <TableCell>{name}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Paper>
      </Box>
    </DashboardLayout>
  );
};
