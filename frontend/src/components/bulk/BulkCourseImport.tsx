import React, { useState, useRef, useMemo } from 'react';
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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material';
import { apiService } from '../../services/apiService';
import { Download as DownloadIcon, Upload as UploadIcon, CloudUpload as CloudUploadIcon } from '@mui/icons-material';
import * as XLSX from 'xlsx';

interface BulkImportResult {
  status: 'success' | 'error' | 'skipped';
  course_code?: string;
  course_title?: string;
  error?: any;
}

const DEPARTMENT_TEMPLATES: Record<string, string> = {
  'CEE': `code,name,weekly_hours,has_lab,lab_weekly_sessions,shared_departments,shared_years
CEE 3311,Fluid Mechanics I,4,true,2,,
CEE 3312,Soil Mechanics I,3,true,2,,
CEE 4311,Hydrology,4,false,0,,
CEE 4312,Foundation Engineering,3,true,1,,
CEE 5311,Advanced Hydrology,4,false,0,,`,

  'EEE': `code,name,weekly_hours,has_lab,lab_weekly_sessions,shared_departments,shared_years
EEE 3021,Digital Electronics,3,true,2,,
EEE 4021,Engineering Electromagnetics,4,false,0,,
EEE 4352,Electrical Machines,4,true,2,,
EEE 5240,Dynamic Systems and Control,3,true,1,,`,

  'MEC': `code,name,weekly_hours,has_lab,lab_weekly_sessions,shared_departments,shared_years
MEC 3111,Thermodynamics I,3,false,0,,
MEC 3211,Mechanics of Machines,4,true,1,,
MEC 4111,Heat Transfer,3,true,1,,
MEC 5111,Advanced Thermodynamics,4,false,0,,`,

  'AEN': `code,name,weekly_hours,has_lab,lab_weekly_sessions,shared_departments,shared_years
AEN 3811,Farm Power,3,true,1,,
AEN 3812,Soil and Water Conservation,3,true,2,,
AEN 4811,Agricultural Mechanization,3,true,1,,
AEN 5811,Advanced Soil Management,4,false,0,,`,

  'GEE': `code,name,weekly_hours,has_lab,lab_weekly_sessions,shared_departments,shared_years
GEE 3111,Geodesy,3,true,1,,
GEE 3211,GIS Fundamentals,3,true,2,,
GEE 4111,Remote Sensing,3,true,2,,
GEE 5111,Spatial Analysis,4,true,1,,`,
};

// Map legacy field names to new field names for backward compatibility
const FIELD_MAPPINGS: Record<string, string> = {
  'course_code': 'code',
  'course_title': 'name',
  'title': 'name',
};

const normalizeHeader = (header: string): string => {
  const normalized = header.trim().toLowerCase();
  return FIELD_MAPPINGS[normalized] || normalized;
};

const parseValue = (header: string, value: string): any => {
  if (header === 'has_lab' || header === 'is_project') {
    return value.toLowerCase() === 'true';
  }
  if (header === 'weekly_hours' || header === 'lab_weekly_sessions' || header === 'session_minutes' || header === 'lab_session_minutes') {
    return Number.parseInt(value) || 0;
  }
  if (header === 'shared_departments') {
    return value ? value.split(';').map(x => x.trim()).filter(Boolean) : [];
  }
  if (header === 'shared_years') {
    return value
      ? value
          .split(';')
          .map(x => x.trim())
          .filter(Boolean)
          .map(x => Number.parseInt(x))
          .filter(x => !Number.isNaN(x))
      : [];
  }
  return value || undefined;
};

const parseCSV = (csv: string): Record<string, any>[] => {
  const lines = csv.trim().split('\n');
  if (lines.length < 2) return [];

  // Normalize headers to match backend schema
  const headers = lines[0].split(',').map(h => normalizeHeader(h));
  const courses = [];

  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;

    const values = lines[i].split(',').map(v => v.trim());
    const course: Record<string, any> = {};

    for (const [idx, header] of headers.entries()) {
      const value = values[idx];
      course[header] = parseValue(header, value);
    }

    courses.push(course);
  }

  return courses;
};

export const BulkCourseImport: React.FC<{ department: string; onComplete?: (courseCodes: string[]) => void }> = ({ department, onComplete }) => {
  const [csvData, setCsvData] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<BulkImportResult[]>([]);
  const [error, setError] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [fileName, setFileName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateCourses = (courses: Record<string, any>[]) => {
    const invalids: BulkImportResult[] = [];
    const invalidRows: { row: Record<string, any>; message: string }[] = [];
    const valids: Record<string, any>[] = [];
    for (const c of courses) {
      const code = c.code?.toString().trim();
      const name = c.name?.toString().trim();
      const weekly = Number.isFinite(c.weekly_hours) ? c.weekly_hours : Number.parseInt(c.weekly_hours);
      if (!code || !name || Number.isNaN(weekly) || weekly <= 0) {
        const message = `Invalid required fields: code=${code || ''}, name=${name || ''}, weekly_hours=${c.weekly_hours}`;
        invalids.push({
          status: 'error',
          course_code: code || c.course_code,
          course_title: name || c.course_title,
          error: message,
        });
        invalidRows.push({ row: c, message });
        continue;
      }
      valids.push({
        ...c,
        code,
        name,
        weekly_hours: weekly,
      });
    }
    return { valids, invalids, invalidRows };
  };

  const preview = useMemo(() => {
    if (!csvData.trim()) return { valids: [], invalids: [], invalidRows: [] as { row: Record<string, any>; message: string }[] };
    const parsed = parseCSV(csvData);
    return validateCourses(parsed);
  }, [csvData]);

  const downloadInvalidRows = () => {
    if (!preview.invalidRows.length) return;
    const defaultHeaders = ['code','name','weekly_hours','has_lab','lab_weekly_sessions','shared_departments','shared_years'];
    const headersSet = new Set<string>(defaultHeaders);
    for (const { row } of preview.invalidRows) {
      Object.keys(row || {}).forEach(k => headersSet.add(k));
    }
    headersSet.add('error');
    const headers = Array.from(headersSet);

    const toCell = (v: any) => {
      if (Array.isArray(v)) return v.join(';');
      if (v === true) return 'true';
      if (v === false) return 'false';
      if (v === undefined || v === null) return '';
      const s = String(v);
      // Escape commas and quotes for CSV
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    };

    const rows = [headers.join(',')];
    for (const { row, message } of preview.invalidRows) {
      const line = headers.map(h => h === 'error' ? toCell(message) : toCell(row?.[h]));
      rows.push(line.join(','));
    }
    const csv = rows.join('\n');
    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv));
    element.setAttribute('download', `invalid_courses_${department}.csv`);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    element.remove();
  };

  const handleTemplateSelect = (dept: string) => {
    setCsvData(DEPARTMENT_TEMPLATES[dept] || '');
    setSelectedTemplate(dept);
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

  const downloadTemplate = () => {
    const template = DEPARTMENT_TEMPLATES[department] || DEPARTMENT_TEMPLATES['CEE'];
    const element = document.createElement('a');
    element.setAttribute(
      'href',
      'data:text/csv;charset=utf-8,' + encodeURIComponent(template)
    );
    element.setAttribute('download', `${department}_courses_template.csv`);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    element.remove();
  };

  const handleBulkImport = async () => {
    try {
      setLoading(true);
      setError('');
      setResults([]);

      const courses = parseCSV(csvData);
      if (courses.length === 0) {
        setError('No valid courses found in CSV');
        return;
      }

      const { valids, invalids } = validateCourses(courses);
      const importResults: BulkImportResult[] = [...invalids];

      // Duplicate precheck: fetch existing courses and flag duplicates
      let existingCodes = new Set<string>();
      try {
        const existing = await (apiService as any).courses.list();
        if (Array.isArray(existing)) {
          for (const c of existing) {
            const code = (c.code || '').toString().toUpperCase();
            if (code) existingCodes.add(code);
          }
        }
      } catch (_) {
        // ignore listing failure; proceed without server-side duplicate check
      }

      const seenInBatch = new Set<string>();
      const filtered: Record<string, any>[] = [];
      for (const c of valids) {
        const codeU = (c.code || '').toUpperCase();
        if (!codeU) continue;
        if (seenInBatch.has(codeU)) {
          importResults.push({ status: 'error', course_code: c.code, course_title: c.name, error: 'Duplicate code in CSV batch' });
          continue;
        }
        if (existingCodes.has(codeU)) {
          importResults.push({ status: 'error', course_code: c.code, course_title: c.name, error: 'Duplicate code already exists in system' });
          continue;
        }
        seenInBatch.add(codeU);
        filtered.push(c);
      }

      if (filtered.length === 0) {
        setResults(importResults);
        setError('No importable rows (invalid or duplicates). Please fix CSV and retry.');
        return;
      }

      for (const course of filtered) {
        try {
          await apiService.courses.create({
            ...course,
            department,
            session_minutes: course.session_minutes || 60,
            lab_session_minutes: course.lab_session_minutes || 180,
          } as any);

          importResults.push({
            status: 'success',
            course_code: course.code,
            course_title: course.name,
          });
        } catch (err: any) {
          importResults.push({
            status: 'error',
            course_code: course.code,
            course_title: course.name,
            error: err?.response?.data?.detail || err.message,
          });
        }
      }

      setResults(importResults);

      // Call onComplete callback with successful course codes
      if (onComplete) {
        const successfulCodes = importResults
          .filter(r => r.status === 'success')
          .map(r => r.course_code!)
          .filter(Boolean);
        if (successfulCodes.length > 0) {
          onComplete(successfulCodes);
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
            Bulk Course Import for {department}
          </Typography>

          <Box sx={{ mb: 3, display: 'flex', gap: 2 }}>
            <FormControl sx={{ minWidth: 200 }}>
              <InputLabel>Load Department Template</InputLabel>
              <Select
                value={selectedTemplate}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                label="Load Department Template"
              >
                <MenuItem value="">-- Select --</MenuItem>
                {Object.keys(DEPARTMENT_TEMPLATES).map(dept => (
                  <MenuItem key={dept} value={dept}>{dept}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={downloadTemplate}
            >
              Download Template
            </Button>
          </Box>

          <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
            CSV Format: code, name, weekly_hours, has_lab, lab_weekly_sessions, shared_departments, shared_years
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
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}>
                <Typography variant="body2">
                  {`Preview Summary: ${preview.valids.length} valid, ${preview.invalids.length} invalid. Will import ${preview.valids.length} rows.`}
                </Typography>
                {preview.invalids.length > 0 && (
                  <Button size="small" variant="outlined" onClick={downloadInvalidRows}>
                    Download Invalid Rows CSV
                  </Button>
                )}
              </Box>
            </Box>
          )}

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          <Button
            variant="contained"
            startIcon={<UploadIcon />}
            onClick={handleBulkImport}
            disabled={loading || !csvData.trim()}
            fullWidth
          >
            {loading ? <CircularProgress size={24} /> : 'Import Courses'}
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
                    <TableCell>Course Code</TableCell>
                    <TableCell>Course Title</TableCell>
                    <TableCell>Message</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {results.map((result, idx) => (
                    <TableRow key={`${result.course_code}-${idx}`}>
                      <TableCell>
                        <Chip
                          label={result.status}
                          color={result.status === 'success' ? 'success' : 'error'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>{result.course_code}</TableCell>
                      <TableCell>{result.course_title}</TableCell>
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
