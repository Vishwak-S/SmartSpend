@echo off
echo Starting SmartSpend Backend...
start cmd /k "cd backend && uvicorn app.main:app --reload"

echo Starting SmartSpend Frontend...
start cmd /k "cd frontend && npm run dev"

echo Both servers are starting! 
echo Backend will be at http://localhost:8000
echo Frontend will be at http://localhost:5173
echo.
echo Press any key to exit this launcher...
pause >nul
