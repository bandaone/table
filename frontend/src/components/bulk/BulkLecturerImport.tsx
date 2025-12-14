import React, { useState, useRef } from 'react';
import { Box, Button, Card, CardContent, TextField, Typography, Alert, CircularProgress, Table, TableBody, TableCell, TableHead, TableRow, Chip } from '@mui/material';
import { CloudUpload as CloudUploadIcon } from '@mui/icons-material';
import * as XLSX from 'xlsx';
import { apiService } from '../../services/apiService';

interface BulkLecturerResult {
  status: 'success' | 'error';
  name?: string;
  message?: string;
}

const TEMPLATE = `name,department,email\nDr. John Doe,CSE,john.doe@example.com\nDr. Jane Roe,EEE,jane.roe@example.com`;

const stripQuotes = (s: string) => s.replace(/^"+|"+$/g, '').trim();

export const BulkLecturerImport: React.FC<{ department?: string; onComplete?: (names: string[]) => void }> = ({ department, onComplete }) => {
  const [data, setData] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<BulkLecturerResult[]>([]);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseCSV = (text: string): Array<{ name: string; department?: string }> => {
    const t = (text || '').trim();
    if (!t) return [];
    const lines = t.split(/\r?\n/).filter(l => l.trim());
    if (!lines.length) return [];
    const split = (line: string, sep: string) => stripQuotes(line.trim()).split(sep).map(s => stripQuotes(s.trim()));
    const trySep = (sep: string) => {
      const first = split(lines[0], sep).map(x => x.toLowerCase());
      const isHeader = first.some(x => ['name','department','email'].includes(x));
      if (isHeader) {
        const headers = first;
        const rows: any[] = [];
        for (let i = 1; i < lines.length; i++) {
          const vals = split(lines[i], sep);
          const row: any = {};
          headers.forEach((h, idx) => row[h] = vals[idx] ?? '');
          rows.push(row);
        }
        return rows.map(r => ({ name: r.name, department: r.department }));
      }
      return lines.map(line => {
        const vals = split(line, sep);
        return { name: vals[0] ?? '', department: vals[1] ?? '' };
      });
    };
    let rows = trySep(',');
    if (!rows.length) rows = trySep(';');
    if (!rows.length) rows = trySep('\t');
    // filter invalid
    return rows.filter(r => r.name && r.name.trim());
  };

  const downloadTemplate = () => {
    const a = document.createElement('a');
    a.setAttribute('href', 'data:text/csv;charset=utf-8,' + encodeURIComponent(TEMPLATE));
    a.setAttribute('download', 'lecturers_template.csv');
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setError('');
      setFileName(file.name);
      if (file.name.endsWith('.csv')) {
        const text = await file.text();
        setData(text);
      } else if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const csv = XLSX.utils.sheet_to_csv(ws);
        setData(csv);
      } else {
        setError('Please upload a CSV or Excel file (.csv, .xlsx, .xls)');
      }
    } catch (e: any) {
      setError('Failed to read file: ' + e.message);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImport = async () => {
    try {
      setLoading(true);
      setError('');
      setResults([]);
      const rows = parseCSV(data);
      if (!rows.length) {
        setError('No valid lecturers found in CSV');
        return;
      }
      // Build payload with only name and department (uppercased)
      const payload = rows.map(r => ({
        name: r.name,
        department: (department || r.department || '').toUpperCase() || undefined,
      }));
      const res = await apiService.lecturers.bulkCreate(payload as any);
      const arr = Array.isArray(res) ? (res as any[]) : [];
      const normalized: BulkLecturerResult[] = arr.map((r: any) => ({
        status: r.status,
        name: r.name,
        message: r.error || (r.status === 'success' ? '✓' : 'Failed'),
      }));
      setResults(normalized);
      const successNames = normalized.filter(r => r.status === 'success' && r.name).map(r => r.name!)
      if (onComplete) onComplete(successNames);
      window.dispatchEvent(new CustomEvent('lecturers-imported', { detail: { count: successNames.length } }));
    } catch (e: any) {
      setError(e.message || 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ p: 2 }}>
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>Bulk Lecturer Import</Typography>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
            Only Name and Department are imported. Email and other details can be added later.
          </Typography>
          <Button variant="outlined" onClick={downloadTemplate} sx={{ mb: 2 }}>Download Template</Button>
          <Box sx={{ mb: 2 }}>
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".csv,.xlsx,.xls" style={{ display: 'none' }} />
            <Button variant="contained" startIcon={<CloudUploadIcon />} onClick={() => fileInputRef.current?.click()} sx={{ mb: 1 }}>Choose File</Button>
            <Typography variant="body2">{fileName || 'No file selected'}</Typography>
          </Box>
          {data && (
            <TextField multiline rows={8} fullWidth value={data} onChange={(e) => setData(e.target.value)} />
          )}
          {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
          <Button variant="contained" onClick={handleImport} disabled={loading || !data.trim()} fullWidth>
            {loading ? <CircularProgress size={24} /> : 'Import Lecturers'}
          </Button>
          {results.length > 0 && (
            <Box sx={{ mt: 2 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Status</TableCell>
                    <TableCell>Name</TableCell>
                    <TableCell>Message</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {results.map((r, idx) => (
                    <TableRow key={`${r.name}-${idx}`}>
                      <TableCell><Chip label={r.status} color={r.status === 'success' ? 'success' : 'error'} size="small" /></TableCell>
                      <TableCell>{r.name}</TableCell>
                      <TableCell>{r.message || '✓'}</TableCell>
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
