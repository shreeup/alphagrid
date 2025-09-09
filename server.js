// Tesla Location API using Google Maps Places API
// Much more reliable than Tesla's internal endpoints

const express = require('express');
const axios = require('axios');
require('dotenv').config();

class GoogleMapsTeslaAPI {
  constructor(googleApiKey) {
    this.app = express();
    this.app.use(express.json());
    this.googleApiKey = googleApiKey;

    // Google Places API base URL
    this.placesApiUrl = 'https://maps.googleapis.com/maps/api/place';

    // Search queries for different Tesla location types
    this.searchQueries = {
      superchargers: [
        'Tesla Supercharger',
        'Tesla Charging Station',
        'Tesla Supercharger Station',
      ],
      stores: ['Tesla Store', 'Tesla Showroom', 'Tesla Sales'],
      service_centers: [
        'Tesla Service Center',
        'Tesla Service',
        'Tesla Repair',
      ],
      body_shops: [
        'Tesla Body Shop',
        'Tesla Collision Center',
        'Tesla Authorized Body Shop',
      ],
      destination_chargers: [
        'Tesla Destination Charger',
        'Tesla Wall Connector',
        'Tesla Destination Charging',
      ],
    };

    this.setupRoutes();
  }

  setupRoutes() {
    this.app.get('/', this.getHome.bind(this));
    // Main endpoint - returns all Tesla locations using Google Maps data
    this.app.get('/api/tesla-locations', this.getAllTeslaLocations.bind(this));

    // Individual location type endpoints
    this.app.get('/api/locations/superchargers', (req, res) =>
      this.getLocationsByType(req, res, 'superchargers')
    );
    this.app.get('/api/locations/stores', (req, res) =>
      this.getLocationsByType(req, res, 'stores')
    );
    this.app.get('/api/locations/service-centers', (req, res) =>
      this.getLocationsByType(req, res, 'service_centers')
    );
    this.app.get('/api/locations/body-shops', (req, res) =>
      this.getLocationsByType(req, res, 'body_shops')
    );
    this.app.get('/api/locations/destination-chargers', (req, res) =>
      this.getLocationsByType(req, res, 'destination_chargers')
    );

    // Geographic filtering
    this.app.get('/api/locations/nearby', this.getNearbyLocations.bind(this));
    this.app.get(
      '/api/locations/country/:country',
      this.getLocationsByCountry.bind(this)
    );

    // Health check
    this.app.get('/health', (req, res) => {
      res.json({ status: 'OK', timestamp: new Date().toISOString() });
    });
  }
  async getHome(req, res) {
    try {
      console.log(
        'The Endpoint fetches all Tesla locations using Google Maps API...'
      );

      // Structure the response
      const response = {
        timestamp: new Date().toISOString(),
        source: 'Will consult Google Maps Places API',
        mainendpoint: `GET /api/tesla-locations - Returns JSON collection of all Tesla location types `,
        otherendpoints: `   GET /api/tesla-locations - All Tesla locations \n
            GET /api/locations/superchargers - Superchargers only. \n
            GET /api/locations/stores - Tesla stores only. \n
            GET /api/locations/service-centers - Service centers only. \n
            GET /api/locations/body-shops - Body shops only. \n
            GET /api/locations/destination-chargers - Destination chargers only. \n
            GET /api/locations/nearby?lat=X&lng=Y&radius=Z - Nearby locations. \n
            GET /api/locations/country/US - Locations by country\n`,
      };
      res.json(response);
    } catch (error) {
      console.error('Error fetching Tesla locations:', error.message);
      res.status(500).json({
        error: 'Failed to fetch data from api endpoint',
        message: error.message,
        timestamp: new Date().toISOString(),
      });
    }
  }

  async getAllTeslaLocations(req, res) {
    try {
      console.log('Fetching all Tesla locations using Google Maps API...');

      // Fetch all location types in parallel
      const locationPromises = Object.keys(this.searchQueries).map(
        async type => {
          const locations = await this.fetchLocationsByType(type);
          return { type, locations };
        }
      );

      const results = await Promise.all(locationPromises);

      // Structure the response
      const response = {
        timestamp: new Date().toISOString(),
        source: 'Google Maps Places API',
        total_locations: 0,
        data: {},
      };

      // Organize results by type
      results.forEach(({ type, locations }) => {
        response.data[type] = locations;
        response.total_locations += locations.length;
      });

      // Add demo drive locations (usually stores that offer test drives)
      response.data.demo_drive_locations = this.extractDemoDriveLocations(
        response.data.stores
      );

      console.log(
        `Successfully fetched ${response.total_locations} total Tesla locations`
      );
      res.json(response);
    } catch (error) {
      console.error('Error fetching Tesla locations:', error.message);
      res.status(500).json({
        error: 'Failed to fetch Tesla locations from Google Maps',
        message: error.message,
        timestamp: new Date().toISOString(),
      });
    }
  }

  async getLocationsByType(req, res, type) {
    try {
      const locations = await this.fetchLocationsByType(type);
      res.json({
        type: type,
        count: locations.length,
        source: 'Google Maps Places API',
        data: locations,
      });
    } catch (error) {
      res.status(500).json({
        error: `Failed to fetch ${type}`,
        message: error.message,
      });
    }
  }

  async fetchLocationsByType(type) {
    const queries = this.searchQueries[type];
    const allLocations = new Map(); // Use Map to avoid duplicates

    for (const query of queries) {
      try {
        console.log(`Searching for: "${query}"`);
        const locations = await this.searchPlaces(query);

        // Add to map using place_id as key to avoid duplicates
        locations.forEach(location => {
          if (!allLocations.has(location.place_id)) {
            allLocations.set(
              location.place_id,
              this.normalizeGooglePlaceData(location, type)
            );
          }
        });
      } catch (error) {
        console.warn(`Failed to search for "${query}":`, error.message);
      }
    }

    return Array.from(allLocations.values());
  }

  async searchPlaces(query, location = null, radius = 50000) {
    const params = {
      query: query,
      key: this.googleApiKey,
      type: 'establishment',
    };

    // Add location bias if provided
    if (location) {
      params.location = `${location.lat},${location.lng}`;
      params.radius = radius;
    }

    try {
      const response = await axios.get(`${this.placesApiUrl}/textsearch/json`, {
        params: params,
        timeout: 10000,
      });

      if (
        response.data.status !== 'OK' &&
        response.data.status !== 'ZERO_RESULTS'
      ) {
        throw new Error(
          `Google Places API error: ${response.data.status} - ${response.data.error_message}`
        );
      }

      let results = response.data.results || [];

      // Get additional pages if available
      let nextPageToken = response.data.next_page_token;
      while (nextPageToken && results.length < 200) {
        // Limit to prevent excessive API calls
        await this.delay(2000); // Required delay for next_page_token

        const nextResponse = await axios.get(
          `${this.placesApiUrl}/textsearch/json`,
          {
            params: {
              pagetoken: nextPageToken,
              key: this.googleApiKey,
            },
            timeout: 10000,
          }
        );

        if (nextResponse.data.status === 'OK') {
          results = results.concat(nextResponse.data.results || []);
          nextPageToken = nextResponse.data.next_page_token;
        } else {
          break;
        }
      }

      console.log(`Found ${results.length} results for "${query}"`);
      return results;
    } catch (error) {
      console.error(`Error searching for "${query}":`, error.message);
      throw error;
    }
  }

  normalizeGooglePlaceData(place, type) {
    return {
      id: place.place_id,
      google_place_id: place.place_id,
      type: type,
      name: place.name,
      address: {
        formatted: place.formatted_address,
        street: this.extractAddressComponent(place, 'route'),
        street_number: this.extractAddressComponent(place, 'street_number'),
        city: this.extractAddressComponent(place, 'locality'),
        state: this.extractAddressComponent(
          place,
          'administrative_area_level_1'
        ),
        postal_code: this.extractAddressComponent(place, 'postal_code'),
        country: this.extractAddressComponent(place, 'country'),
      },
      coordinates: {
        latitude: place.geometry?.location?.lat,
        longitude: place.geometry?.location?.lng,
      },
      rating: place.rating,
      user_ratings_total: place.user_ratings_total,
      price_level: place.price_level,
      status:
        place.business_status ||
        (place.opening_hours?.open_now ? 'OPERATIONAL' : 'UNKNOWN'),
      opening_hours: {
        open_now: place.opening_hours?.open_now,
        periods: place.opening_hours?.periods,
        weekday_text: place.opening_hours?.weekday_text,
      },
      photos:
        place.photos?.map(photo => ({
          reference: photo.photo_reference,
          height: photo.height,
          width: photo.width,
          url: this.getPhotoUrl(photo.photo_reference),
        })) || [],
      website: place.website,
      phone: place.formatted_phone_number,
      international_phone: place.international_phone_number,
      vicinity: place.vicinity,
      types: place.types || [],
      // Tesla-specific data based on type
      tesla_info: this.extractTeslaSpecificInfo(place, type),
    };
  }

  extractTeslaSpecificInfo(place, type) {
    const info = {};

    if (type === 'superchargers') {
      // Try to extract charging information from name or vicinity
      const nameAndVicinity = `${place.name} ${
        place.vicinity || ''
      }`.toLowerCase();

      // Look for stall count patterns
      const stallMatch = nameAndVicinity.match(/(\d+)\s*(stall|charger)/i);
      if (stallMatch) {
        info.estimated_stall_count = parseInt(stallMatch[1]);
      }

      // Look for power rating patterns
      const powerMatch = nameAndVicinity.match(/(\d+)\s*kw/i);
      if (powerMatch) {
        info.estimated_power_kw = parseInt(powerMatch[1]);
      }

      info.connector_types = ['tesla_suc', 'ccs_combo_1']; // Most modern superchargers
      info.charging_speed = 'fast';
    }

    if (type === 'destination_chargers') {
      info.connector_types = ['tesla_hpwc', 'j1772'];
      info.charging_speed = 'slow';
      info.charger_type = 'destination';
    }

    return info;
  }

  extractAddressComponent(place, componentType) {
    if (!place.address_components) return null;

    const component = place.address_components.find(comp =>
      comp.types.includes(componentType)
    );

    return component ? component.long_name : null;
  }

  getPhotoUrl(photoReference, maxWidth = 400) {
    return `${this.placesApiUrl}/photo?photoreference=${photoReference}&maxwidth=${maxWidth}&key=${this.googleApiKey}`;
  }

  extractDemoDriveLocations(stores) {
    // Filter stores that likely offer demo drives
    return stores
      .filter(store => {
        const name = store.name.toLowerCase();
        const types = store.types.join(' ').toLowerCase();

        return (
          name.includes('store') ||
          name.includes('showroom') ||
          types.includes('car_dealer') ||
          types.includes('store')
        );
      })
      .map(store => ({
        ...store,
        type: 'demo_drive_location',
        tesla_info: {
          ...store.tesla_info,
          services: ['test_drive', 'sales', 'consultation'],
        },
      }));
  }

  async getNearbyLocations(req, res) {
    const { lat, lng, radius = 25000, types } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({
        error: 'Latitude and longitude parameters are required',
      });
    }

    try {
      const location = { lat: parseFloat(lat), lng: parseFloat(lng) };
      const searchRadius = parseInt(radius);

      let searchTypes = Object.keys(this.searchQueries);
      if (types) {
        searchTypes = types.split(',').filter(type => this.searchQueries[type]);
      }

      const locationPromises = searchTypes.map(async type => {
        const locations = await this.fetchNearbyLocationsByType(
          type,
          location,
          searchRadius
        );
        return { type, locations };
      });

      const results = await Promise.all(locationPromises);

      const response = {
        center: location,
        radius_meters: searchRadius,
        timestamp: new Date().toISOString(),
        source: 'Google Maps Places API',
        total_locations: 0,
        data: {},
      };

      results.forEach(({ type, locations }) => {
        response.data[type] = locations;
        response.total_locations += locations.length;
      });

      res.json(response);
    } catch (error) {
      res.status(500).json({
        error: 'Failed to fetch nearby Tesla locations',
        message: error.message,
      });
    }
  }

  async fetchNearbyLocationsByType(type, location, radius) {
    const queries = this.searchQueries[type];
    const allLocations = new Map();

    for (const query of queries) {
      try {
        const locations = await this.searchPlaces(query, location, radius);
        locations.forEach(place => {
          if (!allLocations.has(place.place_id)) {
            allLocations.set(
              place.place_id,
              this.normalizeGooglePlaceData(place, type)
            );
          }
        });
      } catch (error) {
        console.warn(`Failed nearby search for "${query}":`, error.message);
      }
    }

    return Array.from(allLocations.values());
  }

  async getLocationsByCountry(req, res) {
    const { country } = req.params;

    try {
      const locationPromises = Object.keys(this.searchQueries).map(
        async type => {
          const locations = await this.fetchLocationsByTypeAndCountry(
            type,
            country
          );
          return { type, locations };
        }
      );

      const results = await Promise.all(locationPromises);

      const response = {
        country: country,
        timestamp: new Date().toISOString(),
        source: 'Google Maps Places API',
        total_locations: 0,
        data: {},
      };

      results.forEach(({ type, locations }) => {
        response.data[type] = locations;
        response.total_locations += locations.length;
      });

      res.json(response);
    } catch (error) {
      res.status(500).json({
        error: `Failed to fetch Tesla locations in ${country}`,
        message: error.message,
      });
    }
  }

  async fetchLocationsByTypeAndCountry(type, country) {
    const queries = this.searchQueries[type];
    const allLocations = new Map();

    for (const query of queries) {
      try {
        const countryQuery = `${query} in ${country}`;
        const locations = await this.searchPlaces(countryQuery);
        locations.forEach(place => {
          if (!allLocations.has(place.place_id)) {
            allLocations.set(
              place.place_id,
              this.normalizeGooglePlaceData(place, type)
            );
          }
        });
      } catch (error) {
        console.warn(
          `Failed to search "${query}" in ${country}:`,
          error.message
        );
      }
    }

    return Array.from(allLocations.values());
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  start(port = 3000) {
    this.app.listen(port, () => {
      console.log(
        `\n🚗 Tesla Location API (Google Maps) running on http://localhost:${port}`
      );
      console.log(`\n📍 Available endpoints:`);
      console.log(`   GET /api/tesla-locations - All Tesla locations`);
      console.log(`   GET /api/locations/superchargers - Superchargers only`);
      console.log(`   GET /api/locations/stores - Tesla stores only`);
      console.log(
        `   GET /api/locations/service-centers - Service centers only`
      );
      console.log(`   GET /api/locations/body-shops - Body shops only`);
      console.log(
        `   GET /api/locations/destination-chargers - Destination chargers only`
      );
      console.log(
        `   GET /api/locations/nearby?lat=X&lng=Y&radius=Z - Nearby locations`
      );
      console.log(`   GET /api/locations/country/US - Locations by country\n`);
      console.log(
        `🔑 Make sure to set your Google Maps API key as GOOGLE_API_KEY environment variable\n`
      );
    });
  }
}

// Usage
const googleApiKey = process.env.GOOGLE_API_KEY || 'your-google-api-key-here';

if (!googleApiKey || googleApiKey === 'your-google-api-key-here') {
  console.error(
    '❌ Please set your Google Maps API key in the GOOGLE_API_KEY environment variable'
  );
  process.exit(1);
}

const api = new GoogleMapsTeslaAPI(googleApiKey);
api.start(process.env.PORT || 4010);

module.exports = GoogleMapsTeslaAPI;
