// 🏥 Nearby Hospitals (FIXED 406 ERROR)
app.post("/nearby", async (req, res) => {
  try {
    const { lat, lng } = req.body;

    const userLat = lat || 11.0168;
    const userLng = lng || 76.9558;

    const query = `
      [out:json][timeout:25];
      node(around:10000,${userLat},${userLng})["amenity"="hospital"];
      out body 20;
    `;

    const response = await axios.get(
      "https://overpass-api.de/api/interpreter",
      {
        params: { data: query },
        headers: {
          "User-Agent": "HealthAI-App/1.0",
          "Accept": "application/json"
        },
        timeout: 20000
      }
    );

    const places = response.data.elements.map(el => ({
      name: el.tags?.name || "Hospital",
      lat: el.lat,
      lng: el.lon,
      rating: (Math.random() * 2 + 3).toFixed(1), // fake rating
      specialty: "General"
    }));

    res.json({
      places,
      district: "your area"
    });

  } catch (error) {
    console.error("OVERPASS ERROR:", error.response?.status, error.message);

    res.json({
      places: [],
      district: "Unavailable"
    });
  }
});