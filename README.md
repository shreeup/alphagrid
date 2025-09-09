Main Endpoint:
GET /api/tesla-locations - Returns JSON collection of all Tesla location types
Search Strategy:

Superchargers: "Tesla Supercharger", "Tesla Charging Station"
Stores: "Tesla Store", "Tesla Showroom"
Service Centers: "Tesla Service Center", "Tesla Service"
Body Shops: "Tesla Body Shop", "Tesla Collision Center"
Destination Chargers: "Tesla Destination Charger", "Tesla Wall Connector"

Additional Features:

Geographic Search: Find locations by lat/lng with radius
Country Filtering: Get all Tesla locations in a specific country
Duplicate Detection: Uses Google's place_id to avoid duplicates
Rich Metadata: Ratings, photos, hours, phone numbers

`\n🚗 Tesla Location API (Google Maps) running on http://localhost:${port}`
`\n📍 Available endpoints:`
` GET /api/tesla-locations - All Tesla locations`
` GET /api/locations/superchargers - Superchargers only`
` GET /api/locations/stores - Tesla stores only`
` GET /api/locations/service-centers - Service centers only`
` GET /api/locations/body-shops - Body shops only`
` GET /api/locations/destination-chargers - Destination chargers only`
` GET /api/locations/nearby?lat=X&lng=Y&radius=Z - Nearby locations`
` GET /api/locations/country/US - Locations by country\n`
`🔑 Make sure to set your Google Maps API key as GOOGLE_API_KEY environment variable\n`
