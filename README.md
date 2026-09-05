# SmartSpend

SmartSpend is an intelligent personal finance manager that automatically parses and categorizes your bank statements from PDFs, Excel, CSV, and Word documents. It provides automated detection of accounts, intelligent categorization, and visual insights into your spending habits.

## Features

- **Universal Import:** Automatically detect and parse bank statements, credit card bills, and Google Pay transaction histories in various formats (.pdf, .xlsx, .csv, .docx).
- **Auto-Categorization:** System learns from your edits and automatically categorizes future transactions based on merchant names.
- **Family Tagging:** Quickly tag transactions as family-related (Wife, Son, Brother, etc.) with a single click. The system learns these relationships and automatically tags them in future statements.
- **Visual Analytics:** View monthly trends, category breakdowns, and spending vs savings metrics.

## Quick Start (Recommended)

The easiest way to run the application is using Docker. This combines both the frontend and backend into a single setup without needing to install Node or Python locally.

### Prerequisites
- Docker and Docker Compose installed on your system.

### Running with Docker

1. Clone the repository and navigate into it:
   ```bash
   git clone https://github.com/Vishwak-S/SmartSpend.git
   cd SmartSpend
   ```

2. Start the application:
   ```bash
   docker compose up --build
   ```

3. Open your browser and go to: [http://localhost](http://localhost)

*Note: The SQLite database and uploaded files are automatically persisted in Docker volumes.*

---

## Manual Setup (Development Mode)

If you want to run the backend and frontend separately for development, follow these steps.

### Backend Setup

Yes, a `venv` (Virtual Environment) is highly recommended to keep the dependencies isolated.

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Create and activate a virtual environment:
   ```bash
   python -m venv venv
   
   # Windows:
   venv\Scripts\activate
   # Mac/Linux:
   source venv/bin/activate
   ```

3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. Initialize the database:
   ```bash
   python init_db.py
   ```

5. Start the backend server:
   ```bash
   uvicorn app.main:app --reload
   ```
   The API will run at http://localhost:8000.

### Frontend Setup

1. Navigate to the frontend directory in a new terminal:
   ```bash
   cd frontend
   ```

2. Install Node dependencies:
   ```bash
   npm install
   ```

3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   The React app will run at http://localhost:5173.

## Environment Variables
The `.env` files are optional for basic running, as defaults are provided in the code/docker-compose, but you can configure database paths, JWT secrets, and more if needed.
