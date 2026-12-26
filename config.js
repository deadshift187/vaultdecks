// iPhone / App Store build config. codemagic.yaml copies this over config.js before building.
// Always the cloud backend (Supabase). ?demo still opens sample data for Apple's reviewers if needed.
// The anon key is public by design: row-level security protects the data. No secret keys here, ever.
window.VI_CONFIG = {
  LOCAL: false,
  DEMO: /[?&]demo/.test(location.search),
  SUPABASE_URL: "https://wvphxklmmgewdgtwnndh.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind2cGh4a2xtbWdld2RndHdubmRoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2NTM1MTgsImV4cCI6MjExMzIyOTUxOH0.Osi1Cv10-Y2E7i1g7BakSyuNjZt5fQBdPiEZAmofPkU",
};
