# Dispatch

"Every front page. Every day. Since 1770."

Dispatch is an interactive newspaper archive that pulls the actual, historical front page of a newspaper on any date from 1770 to 1963, using the Library of Congress Chronicling America API. 

It features a live, real-time sync via Supabase, counting all global searches and plotting them on a heatmap of the United States. 

> **Welcome to the morgue.**
> *That's what journalists have always called the archive. Now you know.*

## Stack
- React + TypeScript
- Vite
- Supabase (for real-time persistence and analytics)
- `react-simple-maps` for the D3-powered US Heatmap
- `date-fns` & `d3-scale` & `lucide-react`

## Environment Setup
Create a `.env` file at the root. You will need to provide your Supabase URL and Anon key.
```env
VITE_SUPABASE_URL=https://<YOUR_PROJ>.supabase.co
VITE_SUPABASE_ANON_KEY=<YOUR_ANON_KEY>
```

In your Supabase SQL editor, create the following table and enable Realtime on it:
```sql
create table searches (
  id uuid default gen_random_uuid() primary key,
  state text not null,
  date text not null,
  created_at timestamp with time zone default now()
);
-- Ensure Realtime is enabled in Database -> Publications for this table!
```

## Running Locally
```bash
npm install
npm run dev
```

## Deployment to Surge
We use Surge to deploy a static build.
1. Build the project:
   ```bash
   npm run build
   ```
2. Deploy the `dist` folder to surge:
   ```bash
   npx surge dist yourappname.surge.sh
   ```
*(Note: Be mindful that Surge is a global static hosting tool. If you use custom routing, add a 200.html to handle client side routes - though this app handles query params purely in React without complex router).*
