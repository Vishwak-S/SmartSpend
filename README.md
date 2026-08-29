# SmartSpend - Personal Finance & Analytics Dashboard

SmartSpend is a full-stack personal finance application that helps you track your expenses, manage your accounts, and analyze your spending habits. It features a powerful universal statement parser that automatically extracts and categorizes transactions from various bank statements (PDFs, Excel, CSVs) using AI-based rule engines.

## 🚀 Tech Stack
- **Frontend**: React, TypeScript, Vite, TailwindCSS, Recharts, React Query
- **Backend**: FastAPI, Python, SQLAlchemy, SQLite (Development), PyMuPDF
- **Architecture**: REST API with JWT Authentication

## 📂 Project Structure
- `/frontend` - React application
- `/backend` - FastAPI server

---

## 🛠️ Prerequisites

Before you begin, ensure you have installed:
- **Node.js** (v18+)
- **Python** (v3.10+)
- **Git**

> **Is a virtual environment (`venv`) required?**  
> While not strictly *required*, it is **highly recommended** to use a virtual environment for the Python backend. This isolates the project's dependencies and prevents conflicts with other Python projects on your machine.

---

## 💻 Installation & Setup

### 1. Clone the repository
```bash
git clone https://github.com/Vishwak-S/SmartSpend.git
cd SmartSpend
```

### 2. Backend Setup
Navigate to the backend directory:
```bash
cd backend
```

**Create and activate a virtual environment (Recommended):**
* On Windows:
  ```bash
  python -m venv venv
  venv\Scripts\activate
  ```
* On macOS/Linux:
  ```bash
  python3 -m venv venv
  source venv/bin/activate
  ```

**Install dependencies:**
```bash
pip install -r requirements.txt
```

**Set up environment variables:**
Create a `.env` file in the `backend/` directory:
```env
# backend/.env
DATABASE_URL=sqlite:///./smartspend.db
SECRET_KEY=your_super_secret_jwt_key_here
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
```

**Initialize Database:**
```bash
python init_db.py
```

### 3. Frontend Setup
Open a new terminal window and navigate to the frontend directory:
```bash
cd frontend
```

**Install dependencies:**
```bash
npm install
```

---

## 🏃‍♂️ Running the Application

### The Easy Way (Windows)
If you are on Windows, you can simply double-click the `start.bat` file in the root directory. It will automatically open two terminal windows and start both the backend and frontend servers.

### The Manual Way
**Start the Backend Server:**
```bash
cd backend
# Make sure your venv is activated!
uvicorn app.main:app --reload
```
The API will be running at `http://localhost:8000`. You can view the API documentation at `http://localhost:8000/docs`.

**Start the Frontend Server:**
```bash
cd frontend
npm run dev
```
The frontend will be running at `http://localhost:5173`.

---

## ✨ Features
* **Universal Statement Parser:** Upload bank statements (PDF, Excel, CSV) from any bank. The app auto-detects the format and extracts transactions.
* **Encrypted PDF Support:** Enter passwords directly in the UI for encrypted bank statements.
* **Auto-Categorization:** A smart engine categorizes transactions automatically.
* **Learning Engine:** Manually change a transaction's category to teach the system. Future transactions from that merchant will automatically be categorized based on your preference!
* **Insights & Analytics:** Deep dive into monthly trends, category spending, and account balances.
* **Full CRUD:** Manage transactions, accounts, and custom categories.
