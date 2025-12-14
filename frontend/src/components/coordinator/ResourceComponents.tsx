import React, { useState } from 'react';
import type { Room } from '../../types/index';
import { useQueryClient } from '@tanstack/react-query';
import { apiService } from '../../services/apiService';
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
  Chip,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ExpandMore as ExpandMoreIcon,
} from '@mui/icons-material';
import { RoomDialog } from '../dialogs/RoomDialog';

export const ResourceManagement: React.FC<{ rooms: Room[] }> = ({ rooms }) => {
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const queryClient = useQueryClient();

  const handleSave = async (roomData: Partial<Room>) => {
    try {
      const equipment = Array.isArray(roomData.equipment)
        ? roomData.equipment
        : typeof roomData.equipment === 'string'
          ? roomData.equipment.split(',').map(item => item.trim()).filter(Boolean)
          : [];

      const payload = {
        name: roomData.name,
        capacity: roomData.capacity,
        building: roomData.building ?? null,
        furniture_type: (roomData as any).furnitureType ?? (roomData as any).type ?? null,
        equipment,
        availability: roomData.availability ?? null,
      };

      if (selectedRoom?.id) {
        await apiService.rooms.update(selectedRoom.id, payload);
      } else {
        await apiService.rooms.create(payload);
      }
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    } catch (error) {
      console.error('Failed to save room:', error);
    }
  };

  const handleDelete = async (roomId: number) => {
    const confirmed = window.confirm('Delete this room? This action cannot be undone.');
    if (!confirmed) return;
    try {
      setDeletingId(roomId);
      await apiService.rooms.delete(roomId);
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
    } catch (error) {
      console.error('Failed to delete room:', error);
      alert('Failed to delete room. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Accordion defaultExpanded>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Typography variant="h6">Room Management</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Button
          startIcon={<AddIcon />}
          variant="contained"
          onClick={() => {
            setSelectedRoom(null);
            setDialogOpen(true);
          }}
        >
          Add Room
        </Button>
        <List>
          {rooms.map((room) => {
            const equipment: string[] = Array.isArray(room.equipment)
              ? room.equipment
              : typeof room.equipment === 'string'
                ? room.equipment.split(',').map(item => item.trim()).filter(Boolean)
                : [];
            const roomType = (room as any).furnitureType ?? (room as any).type ?? 'N/A';
            return (
            <ListItem key={room.id}>
              <ListItemText
                primary={room.name}
                secondary={
                  <>
                    Capacity: {room.capacity} | Type: {roomType}
                    <br />
                    Equipment: {equipment.length ? equipment.map(eq => (
                      <Chip key={eq} label={eq} size="small" style={{ marginRight: 4 }} />
                    )) : 'None'}
                  </>
                }
              />
              <ListItemSecondaryAction>
                <IconButton onClick={() => {
                  setSelectedRoom(room);
                  setDialogOpen(true);
                }}>
                  <EditIcon />
                </IconButton>
                <IconButton
                  onClick={() => handleDelete(room.id)}
                  sx={{ ml: 1 }}
                  disabled={deletingId === room.id}
                  aria-label={`delete-${room.name}`}
                >
                  <DeleteIcon color={deletingId === room.id ? 'disabled' : 'error'} />
                </IconButton>
              </ListItemSecondaryAction>
            </ListItem>
            );
          })}
        </List>
        {dialogOpen && (
            <RoomDialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                room={selectedRoom}
                onSave={handleSave}
            />
        )}
      </AccordionDetails>
    </Accordion>
  );
};
