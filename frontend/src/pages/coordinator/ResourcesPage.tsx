import React, { useEffect } from 'react';
import { DashboardLayout } from '../../components/DashboardLayout';
import { ResourceManagement } from '../../components/coordinator/ResourceComponents';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiService } from '../../services/apiService';
import { BulkVenueImport } from '../../components/bulk/BulkVenueImport';
import { Box } from '@mui/material';

export const ResourcesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { data: rooms = [] } = useQuery({
    queryKey: ['rooms'],
    queryFn: () => apiService.rooms.getAll(),
  });

  useEffect(() => {
    const onImported = () => {
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    };
    window.addEventListener('rooms-imported', onImported as EventListener);
    return () => window.removeEventListener('rooms-imported', onImported as EventListener);
  }, [queryClient]);

  return (
    <DashboardLayout title="Resources Management">
      <Box sx={{ mb: 3 }}>
        <BulkVenueImport onComplete={() => {
          // Refresh rooms after bulk import
          queryClient.invalidateQueries({ queryKey: ['rooms'] });
        }} />
      </Box>
      <ResourceManagement rooms={rooms} />
    </DashboardLayout>
  );
};
