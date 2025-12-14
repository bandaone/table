# Bulk Import File Upload Update

## Summary
Updated the Bulk Course Import feature to support direct Excel/CSV file uploads from your local machine instead of pasting CSV text manually.

## Changes Made

### 1. **Frontend Component Update** (`src/components/bulk/BulkCourseImport.tsx`)
   - Added `xlsx` library for Excel file parsing
   - Replaced text textarea with file upload input
   - Added support for `.csv`, `.xlsx`, and `.xls` files
   - Displays selected filename
   - Shows preview of parsed data before import
   - All linting errors fixed and code optimized

### 2. **Dependencies Added**
   - `xlsx: ^0.18.5` - for Excel file parsing

### 3. **User Interface Changes**
   - **Old**: Paste CSV text in a textarea
   - **New**: 
     - Click "Choose Excel/CSV File" button to select file from local machine
     - File is automatically parsed (CSV or Excel)
     - Preview shows the data that will be imported
     - Can edit preview before importing if needed

## How to Use

### Step 1: Prepare Your Excel/CSV File
Create an Excel file or CSV with the following columns:
- `course_code` - e.g., "ENG 3101"
- `course_title` - e.g., "Engineering Mathematics III"
- `weekly_hours` - e.g., 4
- `has_lab` - true/false
- `lab_weekly_sessions` - e.g., 2
- `shared_departments` - optional, semicolon-separated
- `shared_years` - optional, semicolon-separated

### Step 2: Upload File
1. Click "Choose Excel/CSV File" button
2. Select your `.csv`, `.xlsx`, or `.xls` file from your computer
3. File will be automatically parsed and preview shown

### Step 3: Review & Import
1. Review the preview of the data
2. Edit if needed
3. Click "Import Courses" to complete the bulk import

## File Format Examples

### Excel Format (.xlsx)
Save your data in Excel with these column headers:
```
course_code  | course_title           | weekly_hours | has_lab | lab_weekly_sessions
ENG 3101     | Engineering Math III   | 4            | FALSE   | 0
ENG 3102     | Engineering Physics    | 3            | TRUE    | 1
```

### CSV Format (.csv)
```csv
course_code,course_title,weekly_hours,has_lab,lab_weekly_sessions,shared_departments,shared_years
ENG 3101,Engineering Mathematics III,4,false,0,,
ENG 3102,Engineering Physics,3,true,1,,
ENG 4101,Senior Design Project,2,true,3,,
```

## Features
✅ Supports both Excel (.xlsx, .xls) and CSV files
✅ Automatic file parsing
✅ Preview before import
✅ Error handling with helpful messages
✅ File size validation
✅ Shows success/failure count after import
✅ Department template download still available
