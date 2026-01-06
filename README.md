# On-Call Incident Management System

This is an on-call incident management system that allows teams to define on-call schedules, trigger incidents, and notify the appropriate responders. This system demonstrates core incident response workflow similar to tools like PagerDuty.


## Features

### On-Call Management
- Define on-call schedules with rotation periods
- Determine who is currently on-call for a given schedule
- Support for multiple schedules and services

### Incident Handling
- Create incidents from alerts 
- Track incident lifecycle states: `triggered` → `acknowledged` → `resolved`
- Assign incidents to the current on-call responder
- View incident history and details

### Alerting & Escalation
- Automatic notification of on-call responder when incident is triggered
- Escalation support with configurable timeouts
- Multiple escalation levels
- Manual escalation capability
- Automatic escalation checking


## Architecture


**Key Components**:
- **Frontend**: React app with authentication UI
- **Backend**: Express API with JWT authentication middleware
- **Database**: PostgreSQL for persistent data storage
- **Queue**: Bull queue with Redis for real-time escalations


### Data Models

#### User
- `id`: Unique identifier
- `name`: User's full name
- `email`: Email address
- `phone`: Phone number (optional)

#### Service
- `id`: Unique identifier
- `name`: Service name
- `description`: Service description

#### Schedule
- `id`: Unique identifier
- `name`: Schedule name
- `serviceId`: Associated service
- `rotation`: Array of rotation entries with userId, startTime, endTime
- `escalationPolicy`: Configuration for escalation behavior
  - `initialTimeout`: Time before first escalation (ms)
  - `escalationLevels`: Array of escalation levels with userId and timeout

#### Incident
- `id`: Unique identifier
- `title`: Incident title
- `description`: Incident description
- `serviceId`: Associated service
- `scheduleId`: Associated schedule
- `severity`: low | medium | high
- `state`: triggered | acknowledged | resolved
- `triggeredAt`: Timestamp when incident was created
- `acknowledgedAt`: Timestamp when incident was acknowledged
- `resolvedAt`: Timestamp when incident was resolved
- `assignedTo`: User ID of the on-call responder
- `escalationLevel`: Current escalation level (0-based)
- `escalationPolicy`: Copy of schedule's escalation policy
- `escalationHistory`: Array of escalation events
- `notifications`: Array of notification records

### API Endpoints

#### Authentication (Public)
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - Login and get JWT token
- `GET /api/auth/me` - Get current user profile (requires authentication)

#### Users (Requires Authentication)
- `GET /api/users` - Get all users
- `POST /api/users` - Create a new user
- `GET /api/users/:id` - Get a specific user
- `PUT /api/users/:id` - Update a user

#### Services
- `GET /api/services` - Get all services (optional auth)
- `POST /api/services` - Create a new service (requires authentication)

#### Schedules
- `GET /api/schedules` - Get all schedules with current on-call info (optional auth)
- `POST /api/schedules` - Create a new schedule (requires authentication)
- `GET /api/schedules/:id` - Get a specific schedule (optional auth)
- `GET /api/schedules/:id/oncall` - Get current on-call user for a schedule (optional auth)

#### Incidents
- `GET /api/incidents` - Get all incidents (optional auth)
- `POST /api/incidents` - Create/trigger a new incident (requires authentication)
- `GET /api/incidents/:id` - Get a specific incident (optional auth)
- `PATCH /api/incidents/:id/acknowledge` - Acknowledge an incident (requires authentication)
- `PATCH /api/incidents/:id/resolve` - Resolve an incident (requires authentication)
- `POST /api/incidents/:id/escalate` - Manually escalate an incident (requires authentication)


## Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express** - Web framework
- **PostgreSQL** - Relational database for data persistence
- **pg** - PostgreSQL client library
- **JWT (jsonwebtoken)** - Token-based authentication
- **bcrypt** - Password hashing
- **Bull** - Job queue for real-time escalations
- **Redis** - In-memory data store for Bull queue
- **moment-timezone** - Timezone handling
- **UUID** - Unique identifier generation
- **CORS** - Cross-origin resource sharing
- **dotenv** - Environment variable management

### Frontend
- **React** - UI library
- **Axios** - HTTP client with authentication interceptors
- **CSS3** - Styling

## Setup Instructions

### Prerequisites
- **Node.js** (v14 or higher)
- **npm** (v6 or higher)
- **PostgreSQL** (v12 or higher) - Database server
- **Redis** (v6 or higher) - For Bull queue (optional but recommended)

### Database Setup

1. **Install PostgreSQL** (if not already installed)
   - Windows: Download from https://www.postgresql.org/download/windows/

2. **Create Database**
   ```bash
   # Connect to PostgreSQL
   psql -U postgres
   
   # Create database
   CREATE DATABASE oncall_incident_db;
   
   # Exit psql
   \q
   ```

3. **Run Database Schema**
   ```bash
   cd backend
   npm run db:setup
   ```
   Or manually:
   ```bash
   psql -U postgres -d oncall_incident_db -f database/schema.sql
   ```

### Redis Setup (Optional but Recommended)

1. **Install Redis**
   - Windows: Download from https://redis.io/download or use WSL

2. **Start Redis**
   ```bash
   redis-server
   ```

### Environment Configuration

1. **Create `.env` file in `backend/` directory**
   ```bash
   cd backend
   cp .env.example .env
   ```

2. **Edit `.env` file with your configuration**:
   ```env
   # Database
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=oncall_incident_db
   DB_USER=postgres
   DB_PASSWORD=your_postgres_password
   
   # JWT Secret (CHANGE THIS!)
   JWT_SECRET=your-super-secret-jwt-key-change-in-production
   
   # Redis
   REDIS_HOST=localhost
   REDIS_PORT=6379
   
   ```

### Installation

1. **Navigate to the project directory**
   ```bash
   cd "On-Call Incident Management System"
   ```

2. **Install backend dependencies**
   ```bash
   cd backend
   npm install
   ```

3. **Install frontend dependencies**
   ```bash
   cd ../frontend
   npm install
   ```

### Running the Application

1. **Start PostgreSQL** (if not running as a service)
   ```bash
   # Windows: Start PostgreSQL service
   ```

2. **Start Redis** (if using Bull queue)
   ```bash
   redis-server
   ```

3. **Start the backend server** (in one terminal)
   ```bash
   cd backend
   npm start
   ```
   The backend will run on `http://localhost:5000`

4. **Start the frontend application** (in another terminal)
   ```bash
   cd frontend
   npm start
   ```
   The frontend will run on `http://localhost:3000` and automatically open in your browser.

5. **First Time Setup**
   - Register a new user account through the login page
   - The first user can be created with admin role (modify registration endpoint if needed)
   - Or create users through the API/UI after logging in

### Notes

- **Without Redis**: The system will work but escalations will fall back to polling
- **Database**: All data persists in PostgreSQL, so it survives server restarts
- **Authentication**: You must register/login before accessing most features

## Deployment to Render

This project is ready for deployment to Render cloud platform. The project includes:

-  Environment variable templates
-  Database setup scripts
-  Production-ready build configurations

### Quick Deploy Steps

1. **Push to GitHub**
   ```bash
   git add .
   git commit -m "Deploy to Render"
   git push origin main
   ```

2. **Deploy on Render**
   
3. **Set Environment Variables**
   - Database credentials (auto-set from PostgreSQL service)
   - Redis credentials (auto-set from Redis service)
   - `JWT_SECRET` (generate: `openssl rand -hex 32`)
   - Optional: SendGrid and Twilio credentials

4. **Run Database Schema**
   - Use Render Shell: `npm run db:setup`
   - Or connect via psql and run `database/schema.sql`



### Render Services Required

1. **PostgreSQL Database** - Data persistence
2. **Redis Instance** - Bull queue for escalations
3. **Web Service** - Backend API
4. **Static Site** - Frontend React app

### Environment Variables Reference
## Example Workflows

### 1. Creating an On-Call Schedule

1. Navigate to the **Schedules** tab
2. Click **Create Schedule**
3. Fill in:
   - Schedule name (e.g., "Payment API On-Call")
   - Select a service
   - Add rotation entries with:
     - User assignment
     - Start date/time
     - End date/time
4. Click **Create Schedule**

### 2. Triggering an Incident

1. Navigate to the **Incidents** tab
2. Click **Trigger Incident**
3. Fill in:
   - Title (e.g., "Payment API Down")
   - Description
   - Select the schedule
   - Choose severity level
4. Click **Trigger Incident**
5. The system will automatically:
   - Find the current on-call user
   - Create the incident
   - Notify the on-call user (logged to console)

### 3. Managing an Incident

1. View incidents in the **Incidents** tab
2. For a triggered incident, you can:
   - **Acknowledge** - Mark that you're working on it
   - **Resolve** - Mark the incident as resolved
   - **Escalate** - Manually escalate to the next level

### 4. Escalation Flow

- When an incident is triggered, the on-call user is notified
- If the incident remains in `triggered` state for the configured timeout (default: 5 minutes), it automatically escalates
- Escalation continues through configured levels
- Each escalation is logged in the incident's escalation history


##  Implemented Improvements

### 1. Database Integration (PostgreSQL)
**Status**:  **COMPLETED**

- **PostgreSQL Database**: Replaced in-memory storage with PostgreSQL for persistent data storage
- **Database Schema**: Comprehensive schema with proper relationships, indexes, and constraints
- **Tables Created**:
  - `users` - User accounts with authentication fields
  - `services` - Service definitions
  - `schedules` - On-call schedules
  - `schedule_rotations` - Rotation entries with timezone support
  - `escalation_levels` - Escalation policy configuration
  - `incidents` - Incident records
  - `escalation_history` - Escalation event tracking
  - `notifications` - Notification delivery records
- **Connection Pooling**: Efficient database connection management using `pg` library
- **Transaction Support**: ACID-compliant operations for data integrity

**Explanation**: 
- Migrated from in-memory Maps to PostgreSQL for data persistence
- Used connection pooling to handle concurrent requests efficiently
- Implemented proper database schema with foreign keys and indexes for performance
- All data now persists across server restarts

### 2. Real-Time Escalation (Bull Queue)
**Status**:  **COMPLETED**

- **Bull Queue**: Implemented job queue system using Bull with Redis backend
- **Precise Timing**: Escalations are scheduled as delayed jobs with exact timing (no polling)
- **Job Management**: 
  - Automatic escalation scheduling when incidents are created
  - Job cancellation when incidents are acknowledged/resolved
  - Retry logic for failed escalations
- **Redis Integration**: Uses Redis for job queue storage and coordination

**Explanation**:
- Replaced the 1-minute polling interval with Bull queue for real-time escalations
- Each escalation is scheduled as a delayed job with precise timing
- When an incident is acknowledged/resolved, pending escalation jobs are cancelled
- This ensures escalations happen exactly when needed, not with up to 1-minute delays

### 3. Notification Integration
**Status**:  **COMPLETED**

- **Email Notifications**: Integrated SendGrid for email delivery
- **SMS Notifications**: Integrated Twilio for SMS delivery
- **Fallback Mode**: System gracefully falls back to console logging if services aren't configured
- **Notification Tracking**: All notifications are stored in the database with status (sent/failed)
- **Multi-Channel**: Supports both email and SMS notifications simultaneously

**Explanation**:
- Integrated SendGrid API for email notifications (HTML emails with incident details)
- Integrated Twilio API for SMS notifications (concise text messages)
- If API keys aren't configured, the system logs notifications to console (useful for development)
- All notification attempts are recorded in the database for audit purposes

### 4. Authentication & Authorization (JWT)
**Status**:  **COMPLETED**

- **JWT Authentication**: Secure token-based authentication
- **User Registration/Login**: Complete authentication flow with password hashing (bcrypt)
- **Protected Endpoints**: All API endpoints require authentication
- **Frontend Integration**: Login/Register pages with token management

**Explanation**:
- Implemented JWT (JSON Web Tokens) for stateless authentication
- Passwords are hashed using bcrypt with salt rounds
- Three roles: Admin (full access), Manager (can manage users), User (standard access)
- Frontend stores JWT token and includes it in all API requests
- Middleware checks authentication and authorization on protected routes

### 5. Timezone Support
**Status**:  **COMPLETED**

- **Moment-Timezone**: Using moment-timezone library for timezone handling
- **User Timezones**: Each user can have their own timezone preference
- **Schedule Timezones**: Schedules and rotations support timezone specification
- **Automatic Conversion**: Times are stored in UTC and converted to user's timezone for display
- **Timezone Validation**: Validates timezone strings before storing

**Explanation**:
- All times are stored in UTC in the database (standard practice)
- Users can set their timezone preference (e.g., "Asia/Kolkata")
- When displaying times or checking on-call status, times are converted to the appropriate timezone
- Schedule rotations can specify their timezone, and the system correctly determines who's on-call based on local time


### Medium Priority
1. **Incident Deduplication**: Implement deduplication logic to prevent duplicate incidents.

2. **Schedule Validation**: Add validation for rotation overlaps and gaps.

3. **Metrics & Analytics**: 
   - Mean Time to Acknowledge (MTTA)
   - Mean Time to Resolve (MTTR)
   - Incident frequency
   - On-call load distribution

4. **Schedule Overrides**: Allow temporary overrides for holidays or special circumstances.

5. **Webhooks**: Support webhook integrations for external systems.

### Low Priority
1. **UI/UX Enhancements**: 
    - Real-time updates via WebSockets
    - Better mobile responsiveness
    - Dark mode
    - Incident filtering and search

2. **Testing**: Comprehensive unit and integration tests.



## Project Structure

```
ONCALL INCIDENT MANAGEMENT SYSTEM/
├── backend/
│   ├── server.js                    # Express server and API endpoints
│   ├── package.json                 # Backend dependencies
│   ├── .env.example                 # Environment variables template
│   ├── config/
│   │   └── database.js              # PostgreSQL connection and query helpers
│   ├── middleware/
│   │   └── auth.js                  # JWT authentication 
│   ├── services/
│   │   ├── notificationService.js  
│   │   └── escalationQueue.js      # Bull queue for real-time escalations
│   ├── utils/
│   │   └── timezone.js             # Timezone handling utilities
│   └── database/
│       ├── schema.sql               # PostgreSQL database schema
│       ├── seed.sql                 
│       └── setup.js                 # Database setup script
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── components/
│   │   │   ├── Dashboard.js
│   │   │   ├── Schedules.js
│   │   │   ├── Incidents.js
│   │   │   ├── Users.js
│   │   │   ├── Login.js             # Authentication component
│   │   │   └── *.css                # Component styles
│   │   ├── utils/
│   │   │   └── auth.js              # Authentication utilities and axios config
│   │   ├── App.js
│   │   ├── App.css
│   │   ├── index.js
│   │   └── index.css
│   └── package.json                 # Frontend dependencies
├── README.md                         # This file
├── EXPERIENCE.md                     # Development setup & run document
└── package.json                      # Root package.json with scripts
```


