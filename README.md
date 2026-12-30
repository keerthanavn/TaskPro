# TaskPro – Task Management Application

TaskPro is a full-stack task management application developed using React.js, FastAPI, and MongoDB. It helps users create, organize, manage, and track their daily tasks through a user-friendly interface.

---

## 1. Technologies Used

### Frontend
- React.js
- Vite
- Ant Design
- Material UI
- Axios
- React Router DOM
- Day.js

### Backend
- Python
- FastAPI
- Uvicorn
- PyMongo
- PyJWT
- pwdlib
- Argon2
- Pydantic
- python-dotenv
- python-multipart

### Database and Cloud Services
- MongoDB
- Cloudinary

---

## 2. Features

- User Registration and Login
- JWT-based Authentication
- Dashboard with Task Statistics
- Create, View, Update, and Delete Tasks
- Category Management
- Calendar View
- Task Attachments
- User Profile Management
- Settings Management
- Responsive User Interface

---

## 3. Prerequisites

Install the following software before setting up the project.

| Software | Purpose |
|---|---|
| Python 3.13 | Run the backend |
| Node.js | Run the frontend |
| npm | Install frontend packages |
| MongoDB Atlas or MongoDB Server | Database |
| Git | Clone and manage the repository |
| VS Code | Code editor |

**Verify Python installation:**

```bash
python --version
```

**Verify Node.js installation:**

```bash
node --version
```

**Verify npm installation:**

```bash
npm --version
```

**Verify Git installation:**

```bash
git --version
```

---

## 4. Clone the Repository

**Step 1: Clone the project**

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

**Step 2: Navigate to the project folder**

```bash
cd TaskPro
```

Replace `YOUR_GITHUB_REPOSITORY_URL` with the actual GitHub repository URL.

---

## 5. Project Structure

```text
TaskPro/
│
├── backend/
│   ├── app/
│   │   ├── routes/
│   │   ├── utils/
│   │   ├── database.py
│   │   └── main.py
│   │
│   ├── requirements.txt
│   └── .env
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── App.jsx
│   │
│   ├── package.json
│   └── index.html
│
├── .gitignore
└── README.md
```

**Note:** This is an overview of the main folders. Additional files and folders may exist in the actual project.

---

## 6. Backend Setup

**Step 1: Navigate to the backend folder**

```bash
cd backend
```

**Step 2: Create a Python virtual environment**

A virtual environment keeps project-specific Python packages separate from other Python projects.

```bash
python -m venv venv
```

**Step 3: Activate the virtual environment (Windows)**

```bash
venv\Scripts\activate
```

**Step 4: Install backend dependencies**

```bash
pip install -r requirements.txt
```

The `requirements.txt` file contains the required Python packages and their versions.

### Important Backend Packages

| Package | Purpose |
|---|---|
| FastAPI | Creates REST APIs |
| Uvicorn | Runs the FastAPI server |
| PyMongo | Connects Python with MongoDB |
| PyJWT | Handles JWT authentication |
| pwdlib | Password hashing |
| Argon2 | Supports secure password hashing |
| Pydantic | Validates request data |
| python-dotenv | Loads environment variables |
| python-multipart | Handles form data and file uploads |
| email-validator | Validates email addresses |

---

## 7. Backend Environment Configuration

Create a file named **`.env`** inside the `backend` folder.

Add the following configuration:

```env
# MongoDB Configuration
MONGO_URI=your_mongodb_connection_string

# JWT Authentication
JWT_SECRET_KEY=your_secret_key
JWT_ALGORITHM=HS256

# Cloudinary Configuration
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

Replace the placeholder values with your own credentials.

### Environment Variable Description

| Variable | Description |
|---|---|
| MONGO_URI | MongoDB connection string |
| JWT_SECRET_KEY | Secret key used for JWT authentication |
| JWT_ALGORITHM | Algorithm used to sign JWT tokens |
| CLOUDINARY_CLOUD_NAME | Cloudinary cloud name |
| CLOUDINARY_API_KEY | Cloudinary API key |
| CLOUDINARY_API_SECRET | Cloudinary API secret |

### MongoDB Database

TaskPro uses the following MongoDB database:

**Database Name:** `TaskProDB`

**Collections:**

- `users` – Stores user information.
- `tasks` – Stores task information.
- `categories` – Stores category information.

---

## 8. Run the Backend Server

Make sure the virtual environment is activated.

**Start the FastAPI server:**

```bash
uvicorn app.main:app --reload
```

The backend server will start at:

http://127.0.0.1:8000

### API Documentation

FastAPI provides interactive API documentation using Swagger UI.

Open:

http://127.0.0.1:8000/docs

You can view and test the available API endpoints using the documentation page.

---

## 9. Frontend Setup

Open a **new terminal**. Keep the backend server running.

**Step 1: Navigate to the frontend folder**

```bash
cd frontend
```

**Step 2: Install frontend dependencies**

```bash
npm install
```

This command reads `package.json` and installs the required frontend packages.

### Important Frontend Packages

| Package | Purpose |
|---|---|
| React | Builds the user interface |
| React DOM | Renders React components |
| Vite | Frontend development server |
| Ant Design | Provides UI components |
| @ant-design/icons | Provides Ant Design icons |
| Material UI | Provides UI components |
| @mui/icons-material | Provides Material UI icons |
| Axios | Sends HTTP requests to the backend |
| React Router DOM | Handles frontend navigation |
| Day.js | Handles dates and times |

**Step 3: Start the frontend development server**

```bash
npm run dev
```

The frontend application will be available at:

http://localhost:5173

---

## 10. Available Frontend Commands

| Command | Purpose |
|---|---|
| `npm install` | Installs frontend dependencies |
| `npm run dev` | Starts the development server |
| `npm run build` | Creates a production build |
| `npm run preview` | Previews the production build |
| `npm run lint` | Checks code using ESLint |

---

## 11. Run the Complete Application

TaskPro requires both backend and frontend servers to run simultaneously.

### Terminal 1 – Backend

**Navigate to backend:**

```bash
cd backend
```

**Activate virtual environment:**

```bash
venv\Scripts\activate
```

**Start backend server:**

```bash
uvicorn app.main:app --reload
```

### Terminal 2 – Frontend

**Navigate to frontend:**

```bash
cd frontend
```

**Install dependencies (first time only):**

```bash
npm install
```

**Start frontend server:**

```bash
npm run dev
```

Once both servers are running, open the application:

http://localhost:5173

---

## 12. Troubleshooting

### Python Module Not Found

If you get an error saying a Python module is missing:

```bash
pip install -r requirements.txt
```

Make sure the virtual environment is activated.

### MongoDB Connection Error

- Check the `MONGO_URI` value in the `.env` file.
- Verify your MongoDB Atlas connection.
- Check your network access settings in MongoDB Atlas.
- Ensure your database credentials are correct.

### Frontend Dependency Error

Run:

```bash
npm install
```

### Backend Port Already in Use

Run the backend on another port:

```bash
uvicorn app.main:app --reload --port 8001
```

If you change the backend port, update the frontend API configuration accordingly.

### File Upload Error

Make sure `python-multipart` is included in `requirements.txt`.

Install it if necessary:

```bash
pip install python-multipart
```

---

## 13. Security Guidelines

- Never upload `.env` files to GitHub.
- Never expose MongoDB credentials.
- Never share JWT secret keys.
- Never expose Cloudinary API secrets.
- Use your own credentials when configuring the application.

Make sure `.gitignore` contains:

```gitignore
.env
venv/
__pycache__/
*.pyc
node_modules/
dist/
```

---

## 14. Future Improvements

- Advanced Task Search and Filters
- Task Priority Management
- Task Reminders and Notifications
- Improved Calendar Event Management
- Additional Dashboard Analytics

---

## 15. License

This project is developed for educational and demonstration purposes.

---

## Ask TaskPro and Productivity Reports

### Ask TaskPro (`/ask-taskpro`)
An AI assistant that finds, creates, updates and deletes your tasks from plain English.

- The AI only works out what you asked for. FastAPI validates it and reads MongoDB, always limited to the signed-in user.
- New tasks and changes appear as previews. Nothing is saved until you confirm, and saving uses the existing `/tasks/` APIs.
- Deleting works one task at a time, only after you confirm, through `DELETE /tasks/{id}`. It also removes attachments and cannot be undone.
- The conversation is kept in the page only and is cleared on refresh.

### Productivity Reports (`/reports`)
- Python calculates every number. The AI only comments on them, when you select **Generate**.
- Daily: tasks due today. Weekly: tasks due Monday to Sunday.
- Overdue means not completed and due before today.
- "Finished" counts use `completed_at`, recorded from now on when a task is marked Completed. Tasks completed earlier have no date.

### AI setup (`backend/.env`)
Add one key, then restart the backend. Claude is used first, then Gemini; with no key, the local Ollama model is used.

```
ANTHROPIC_API_KEY=
# or
GEMINI_API_KEY=
```

Optional: `ASSISTANT_PROVIDER` (`anthropic`, `gemini`, `ollama`), `ANTHROPIC_MODEL`, `GEMINI_MODEL`. Smart Capture uses its own `AI_PROVIDER` setting (`ollama`, `anthropic` or `gemini`).

On Gemini's free tier, Google may use what you send to improve its products, so use test data only.

### New APIs
| API | Purpose |
|---|---|
| `POST /assistant/message` | Reply, matching tasks, or a preview |
| `GET /reports/daily`, `GET /reports/weekly` | Report numbers (`today`, `tz_offset_minutes`) |
| `POST /reports/insights` | AI observations and suggestions |

### Tests
Run from the `backend` folder. They use an in-memory database and a stand-in AI.

```bash
pip install pytest mongomock httpx
python -m pytest tests
```
