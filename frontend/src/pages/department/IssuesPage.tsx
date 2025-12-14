import React from 'react';
import { DashboardLayout } from '../../components/DashboardLayout';
import { IssuesPanel } from '../../components/department/IssuesPanel';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '../../services/apiService';
import { useAuthStore } from '../../stores/authStore';

export const IssuesPage: React.FC = () => {
  const { user } = useAuthStore();
  const { data: validation = { status: 'valid', issues: [] as string[] } } = useQuery<{ status: string; issues: string[] }>({
    queryKey: ['departmentIssues', user?.department],
    queryFn: () => apiService.departments.validate(user?.department || ''),
    enabled: !!user?.department,
    initialData: { status: 'valid', issues: [] as string[] },
  });
  const issues = Array.isArray(validation.issues) ? validation.issues.map((msg) => ({
    type: 'validation',
    message: msg,
    severity: 'warning' as const,
  })) : [];

  return (
    <DashboardLayout title="Department Issues">
      <IssuesPanel issues={issues} />
    </DashboardLayout>
  );
};
