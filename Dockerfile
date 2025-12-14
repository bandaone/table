# Stage 1: Build the frontend (use glibc image to avoid rollup musl binary issues)
FROM node:18-bullseye-slim AS frontend-builder

WORKDIR /app/frontend

# Copy package.json only (ignore lock file to avoid platform mismatch)
COPY frontend/package.json ./

# Fresh install for Linux glibc platform
RUN npm install

# Copy the rest of the frontend source code
COPY frontend/ .

# Remove any Windows-specific binaries and reinstall for Linux
RUN rm -rf node_modules package-lock.json \
    && npm install \
    && npm run build

# Stage 2: Build the backend and serve the frontend
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Configure pip for better network resilience
RUN pip config set global.timeout 1000 \
    && pip config set global.retries 10

# Install backend dependencies in smaller chunks for better reliability
COPY backend/requirements.txt .
RUN pip install --no-cache-dir --default-timeout=1000 pip setuptools wheel
RUN pip install --no-cache-dir --default-timeout=1000 pandas numpy
RUN pip install --no-cache-dir --default-timeout=1000 fastapi uvicorn sqlalchemy psycopg2-binary
RUN pip install --no-cache-dir --default-timeout=1000 -r requirements.txt

# Copy the backend application code
COPY backend/ .

# Copy the HODs csv file for user seeding
COPY hods.csv .

# Copy the built frontend from the builder stage
COPY --from=frontend-builder /app/frontend/dist /app/static

# Expose the port the app runs on
EXPOSE 8000

# Run the application
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
