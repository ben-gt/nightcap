// leaflet ships no bundled types and @types/leaflet is not installed;
// Map.web.tsx only uses it dynamically on web, so an untyped module is enough.
declare module 'leaflet';
