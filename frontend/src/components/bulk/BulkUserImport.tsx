import React, { useState, useRef } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  TextField,
  Typography,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Chip,
} from '@mui/material';
import { apiService } from '../../services/apiService';
import { Download as DownloadIcon, CloudUpload as CloudUploadIcon } from '@mui/icons-material';
import * as XLSX from 'xlsx';

interface BulkImportResult {
  status: 'success' | 'error' | 'skipped';
  username?: string;
  error?: string;
}

const USER_TEMPLATE = `username,password,role,department
coord1,SecurePass123,coordinator,
hod_cee,Password123,hod,CEE
hod_eee,Password123,hod,EEE
hod_mec,Password123,hod,MEC
delegate_cee,Password123,delegate,CEE`;

const parseValue = (_header: string, value: string): any => {
  return value?.trim() || undefined;
};

const parseCSV = (csv: string): Record<string, any>[] => {
  const lines = csv.trim().split('\n');
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const users = [];

  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;

    const values = lines[i].split(',').map(v => v.trim());
    const user: Record<string, any> = {};

    for (const [idx, header] of headers.entries()) {
      const value = values[idx];
      user[header] = parseValue(header, value);
    }

    users.push(user);
  }

  return users;
};

export const BulkUserImport: React.FC<{ onComplete?: (usernames: string[]) => void }> = ({ onComplete }) => {
  const [csvData, setCsvData] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<BulkImportResult[]>([]);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const downloadTemplate = () => {
    const element = document.createElement('a');
    element.setAttribute(
      'href',
      'data:text/csv;charset=utf-8,' + encodeURIComponent(USER_TEMPLATE)
    );
    element.setAttribute('download', 'users_template.csv');
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    element.remove();
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setError('');
      setFileName(file.name);

      if (file.name.endsWith('.csv')) {
        file.text().then(text => setCsvData(text)).catch(err => setError('Failed to read file: ' + err.message));
      } else if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        file.arrayBuffer().then((arrayBuffer) => {
          try {
            const workbook = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
            const worksheet = workbook.Sheets[workbook.SheetNames[0]];
            const csv = XLSX.utils.sheet_to_csv(worksheet);
            setCsvData(csv);
          } catch (err: any) {
            setError('Failed to parse Excel file: ' + err.message);
          }
        }).catch(err => setError('Failed to read file: ' + err.message));
      } else {
        setError('Please upload a CSV or Excel file (.csv, .xlsx, .xls)');
      }
    } catch (err: any) {
      setError('File upload failed: ' + err.message);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleBulkImport = async () => {
    try {
      setLoading(true);
      setError('');
      setResults([]);

      const users = parseCSV(csvData);
      if (users.length === 0) {
        setError('No valid users found in CSV');
        return;
      }

      const importResults: BulkImportResult[] = [];
      for (const user of users) {
        try {
          // Validate required fields
          if (!user.username || !user.password || !user.role) {
            importResults.push({
              status: 'error',
              username: user.username || 'unknown',
              error: 'Missing required fields (username, password, role)',
            });
            continue;
          }

          // Validate role
          if (!['coordinator', 'hod', 'delegate'].includes(user.role.toLowerCase())) {
            importResults.push({
              status: 'error',
              username: user.username,
              error: 'Invalid role. Must be: coordinator, hod, or delegate',
            });
            continue;
          }

          // Non-coordinators need department
          if (user.role.toLowerCase() !== 'coordinator' && !user.department) {
            importResults.push({
              status: 'error',
              username: user.username,
              error: 'Department required for non-coordinator roles',
            });
            continue;
          }

          await apiService.users.create({
            username: user.username,
            password: user.password,
            role: user.role.toLowerCase(),
            department: user.department?.toUpperCase() || null,
          });

          importResults.push({
            status: 'success',
            username: user.username,
          });
        } catch (err: any) {
          importResults.push({
            status: 'error',
            username: user.username,
            error: err.response?.data?.detail || err.message,
          });
        }
      }

      setResults(importResults);

      if (onComplete) {
        const successfulUsernames = importResults
          .filter(r => r.status === 'success')
          .map(r => r.username!)
          .filter(Boolean);
        if (successfulUsernames.length > 0) {
          onComplete(successfulUsernames);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Import failed');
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
            Bulk User Import
          </Typography>

          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={downloadTemplate}
            sx={{ mb: 3 }}
          >
            Download Template
          </Button>

          <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
            CSV Format: <strong>username, password, role, department</strong>
            <br />
            Roles: coordinator, hod, delegate
            <br />
            Note: Department is required for hod and delegate roles
          </Typography>

          <Box sx={{ mb: 3, p: 2, border: '2px dashed #ccc', borderRadius: 1, textAlign: 'center', bgcolor: '#f9f9f9' }}>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".csv,.xlsx,.xls"
              style={{ display: 'none' }}
            />
            <Button
              variant="contained"
              component="span"
              startIcon={<CloudUploadIcon />}
              onClick={() => fileInputRef.current?.click()}
              sx={{ mb: 2 }}
            >
              Choose Excel/CSV File
            </Button>
            <Typography variant="body2" sx={{ mt: 1 }}>
              {fileName ? `Selected: ${fileName}` : 'No file selected yet'}
            </Typography>
          </Box>

          {csvData && (
            <Box sx={{ mb: 3, p: 2, bgcolor: '#f0f0f0', borderRadius: 1, maxHeight: 300, overflow: 'auto' }}>
              <Typography variant="subtitle2" gutterBottom>Preview:</Typography>
              <TextField
                multiline
                rows={8}
                fullWidth
                value={csvData}
                onChange={(e) => setCsvData(e.target.value)}
                variant="outlined"
                size="small"
                sx={{ fontFamily: 'monospace', fontSize: '0.85rem' }}
              />
            </Box>
          )}

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          <Button
            variant="contained"
            onClick={handleBulkImport}
            disabled={loading || !csvData.trim()}
            fullWidth
          >
            {loading ? <CircularProgress size={24} /> : 'Import Users'}
          </Button>

          {results.length > 0 && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="h6" gutterBottom>
                Import Results: {successCount} Success, {errorCount} Failed
              </Typography>

              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Status</TableCell>
                    <TableCell>Username</TableCell>
                    <TableCell>Message</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {results.map((result, idx) => (
                    <TableRow key={`${result.username}-${idx}`}>
                      <TableCell>
                        <Chip
                          label={result.status}
                          color={result.status === 'success' ? 'success' : 'error'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>{result.username}</TableCell>
                      <TableCell>{result.error || '✓'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
};
