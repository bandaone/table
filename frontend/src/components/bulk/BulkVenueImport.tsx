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
  name?: string;
  error?: string;
}

const VENUE_TEMPLATE = `name,capacity,building,furniture_type,equipment,availability
LT-101,100,Building A,Tables & Chairs,"projector; whiteboard",Mon-Fri 08:00-17:00
LT-102,80,Building A,Tables & Chairs,"projector; screen",Mon-Fri 08:00-17:00
LAB-201,40,Building B,Lab Benches,"equipment; projector",Mon-Fri 09:00-18:00
SEM-301,60,Building C,Chairs,"whiteboard",Mon-Fri 08:00-17:00
LAB-202,35,Building B,Lab Benches,"equipment",Mon-Fri 09:00-18:00`;

const stripQuotes = (s: string): string => s.replace(/^"+|"+$/g, '').trim();

const parseValue = (header: string, value: any): any => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') {
    value = stripQuotes(value);
  }
  if (header === 'capacity') {
    if (typeof value === 'number') return value;
    const n = Number.parseInt(String(value));
    return Number.isNaN(n) ? 0 : n;
  }
  if (header === 'equipment') {
    // Accept arrays or delimited strings (semicolon or comma)
    if (Array.isArray(value)) return value.map(x => String(x).trim()).filter(Boolean);
    const text = String(value);
    return text ? text.split(/[;|,]/).map(x => x.trim()).filter(Boolean) : [];
  }
  if (header === 'availability') {
    // Keep as string; backend will relax/normalize
    return String(value);
  }
  return value;
};

const normalizeRow = (row: Record<string, any>): Record<string, any> => {
  const out: Record<string, any> = {};
  for (const key of Object.keys(row)) {
    const lc = key.toLowerCase().trim();
    out[lc] = row[key];
  }
  // Map common aliases
  if (out['room_name'] && !out['name']) out['name'] = out['room_name'];
  if (out['type'] && !out['furniture_type']) out['furniture_type'] = out['type'];
  return out;
};

const parseCSV = (data: string): Record<string, any>[] => {
  const outFromRows = (rows: Record<string, any>[]) => rows.map((r) => {
    const nr = normalizeRow(r);
    return {
      name: parseValue('name', nr['name']),
      capacity: parseValue('capacity', nr['capacity']),
      building: parseValue('building', nr['building']),
      furniture_type: parseValue('furniture_type', nr['furniture_type']),
      equipment: parseValue('equipment', nr['equipment']),
      availability: parseValue('availability', nr['availability']),
    };
  }).filter(v => {
    const required = ['name','capacity','building','furniture_type','equipment','availability'] as const;
    for (const k of required) {
      const val = (v as any)[k];
      if (val === undefined || val === null) return false;
      if (Array.isArray(val)) { if (val.length === 0) return false; }
      else if (String(val).trim() === '') return false;
    }
    return true;
  });

  const text = (data || '').trim();
  if (!text) return [];

  // 1) Try JSON array
  if (text.startsWith('[')) {
    try {
      const arr = JSON.parse(text);
      if (Array.isArray(arr)) return outFromRows(arr as Record<string, any>[]);
    } catch {}
  }
  // 2) Try line-delimited JSON
  if (text.startsWith('{') && text.includes('}\n')) {
    const rows: Record<string, any>[] = [];
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      const ln = line.trim();
      if (!ln) continue;
      try {
        rows.push(JSON.parse(ln));
      } catch {}
    }
    if (rows.length) return outFromRows(rows);
  }
  // 3) Try CSV via csv_to_sheet with common separators
  const tryCsv = (sep: string) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (!lines.length) return [] as Record<string, any>[];
    const split = (line: string) => {
      const cleaned = line.trim();
      // Handle lines wrapped entirely in quotes: "a,b,c"
      const unwrapped = stripQuotes(cleaned);
      return unwrapped.split(sep).map(s => stripQuotes(s.trim()));
    };
    // Detect header: first line contains non-numeric tokens like 'name'
    const first = split(lines[0]).map(s => s.toLowerCase());
    const headerLike = ['name','room_name','capacity','building','furniture_type','type','equipment','availability'];
    const isHeader = first.some(tok => headerLike.includes(tok));
    if (isHeader) {
      const headers = first;
      const rows: Record<string, any>[] = [];
      for (let i = 1; i < lines.length; i++) {
        const vals = split(lines[i]);
        const row: Record<string, any> = {};
        headers.forEach((h, idx) => { row[h] = vals[idx] ?? ''; });
        rows.push(row);
      }
      return outFromRows(rows);
    }
    // Headerless mapping by fixed column order
    const rows = lines.map(line => {
      const vals = split(line);
      return {
        name: vals[0] ?? '',
        capacity: vals[1] ?? '',
        building: vals[2] ?? '',
        furniture_type: vals[3] ?? '',
        equipment: vals[4] ?? '',
        availability: vals[5] ?? '',
      };
    });
    return outFromRows(rows);
  };
  let parsed = tryCsv(',');
  if (!parsed.length) parsed = tryCsv(';');
  if (!parsed.length) parsed = tryCsv('\t');
  if (parsed.length) return parsed;

  // 4) Fallback: read via workbook parser
  try {
    const wb = XLSX.read(text, { type: 'string' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' }) as Record<string, any>[];
    if (rows && rows.length) return outFromRows(rows);
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as any[][];
    if (Array.isArray(aoa) && aoa.length) {
      const mapped = aoa
        .filter(r => r && r.length && String(r[0]).trim())
        .map(r => ({
          name: r[0],
          capacity: r[1],
          building: r[2],
          furniture_type: r[3],
          equipment: r[4],
          availability: r[5],
        }));
      if (mapped.length) return outFromRows(mapped);
    }
  } catch {}

  // 5) Last resort: minimal split assuming comma headers
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length >= 2) {
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const venues: Record<string, any>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',');
      const venue: Record<string, any> = {};
      headers.forEach((h, idx) => {
        const raw = values[idx] ?? '';
        venue[h] = parseValue(h, raw);
      });
      venues.push(venue);
    }
    return outFromRows(venues);
  }
  return [];
};

export const BulkVenueImport: React.FC<{ onComplete?: (roomNames: string[]) => void }> = ({ onComplete }) => {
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
      'data:text/csv;charset=utf-8,' + encodeURIComponent(VENUE_TEMPLATE)
    );
    element.setAttribute('download', 'rooms_template.csv');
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

      // Read as text for CSV files
      if (file.name.endsWith('.csv')) {
        file.text().then(text => setCsvData(text)).catch(err => setError('Failed to read file: ' + err.message));
      } else if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        // For Excel files, we'll use a different approach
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

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleBulkImport = async () => {
    try {
      setLoading(true);
      setError('');
      setResults([]);

      const venues = parseCSV(csvData);
      if (venues.length === 0) {
        setError('No valid rooms found in CSV');
        return;
      }

      const importResults: BulkImportResult[] = [];
      for (const venue of venues) {
        try {
          await apiService.rooms.create({
            ...venue,
          } as any);

          importResults.push({
            status: 'success',
            name: venue.name,
          });
        } catch (err: any) {
          importResults.push({
            status: 'error',
            name: venue.name,
            error: err.response?.data?.detail || err.message,
          });
        }
      }

      setResults(importResults);

      // Emit an event with the number of successfully imported rooms to allow count updates elsewhere
      try {
        const successful = importResults.filter(r => r.status === 'success').length;
        window.dispatchEvent(new CustomEvent('rooms-imported', { detail: { count: successful } }));
      } catch {}

      // Call onComplete callback with successful room names
      if (onComplete) {
        const successfulNames = importResults
          .filter(r => r.status === 'success')
          .map(r => r.name!)
          .filter(Boolean);
        if (successfulNames.length > 0) {
          onComplete(successfulNames);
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
            Bulk Room Import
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
            CSV Format: <strong>name, capacity, building, furniture_type, equipment, availability</strong> (headers optional if using this exact order)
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
            {loading ? <CircularProgress size={24} /> : 'Import Rooms'}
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
                    <TableCell>Room Name</TableCell>
                    <TableCell>Message</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {results.map((result, idx) => (
                    <TableRow key={`${result.name || idx}-${idx}`}>
                      <TableCell>
                        <Chip
                          label={result.status}
                          color={result.status === 'success' ? 'success' : 'error'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>{result.name}</TableCell>
                      <TableCell>{typeof result.error === 'string' ? result.error : JSON.stringify(result.error || '✓')}</TableCell>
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
