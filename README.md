# ChangeOps

ChangeOps is a change-management dashboard for reviewing, organizing, and monitoring IT change activity.

## Overview

The dashboard supports current and historical change records, provides search and filtering, and highlights major or emergency changes and expected downtime. It can use locally imported CSV data or retrieve change records from SysAid.

Key capabilities include:

- Tracking current, completed, and rejected changes
- Filtering and summarizing change activity
- Importing and exporting change data
- Retaining browser-local data between sessions
- Retrieving change records from SysAid through a server-side integration

## Tech Stack

- **Frontend:** React 19 and TypeScript
- **Build and development:** Vite
- **Styling:** Tailwind CSS
- **UI:** Lucide icons and Motion animations
- **Data import:** Papa Parse for CSV files
- **API integration:** Azure Static Web Apps serverless functions
- **Change source:** SysAid
- **Deployment:** GitHub Pages and Azure Static Web Apps
