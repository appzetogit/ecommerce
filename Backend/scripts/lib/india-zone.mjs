/**
 * One delivery zone covering all of India, as a plain lat/lng ring.
 *
 * It is a simplified outline: towns within a few kilometres of a land border
 * may fall on the wrong side. The ring runs across the sea so that the Andaman
 * & Nicobar Islands and Lakshadweep are inside the same single zone.
 */
const RING = [
    // Gujarat, Rajasthan, Punjab
    [23.6, 68.0], [24.3, 68.9], [24.6, 71.0], [25.6, 70.4], [26.6, 69.6], [27.9, 70.5], [28.0, 71.9],
    [29.0, 72.9], [29.9, 73.4], [30.4, 73.9], [31.1, 74.45], [31.65, 74.55], [32.1, 74.9],
    // Jammu & Kashmir, Ladakh
    [32.5, 74.6], [33.0, 73.95], [34.0, 73.7], [34.8, 73.5], [36.9, 73.5], [37.1, 75.5], [35.6, 77.9],
    [35.6, 80.2], [33.5, 79.4], [32.5, 79.3], [31.4, 78.9],
    // Uttarakhand, Uttar Pradesh, Bihar (Nepal border)
    [31.2, 79.3], [30.6, 80.6], [30.2, 81.0], [29.8, 80.6], [29.0, 80.2], [28.6, 80.7], [28.35, 81.2],
    [27.95, 81.4], [27.45, 82.7], [27.5, 83.4], [27.35, 84.0], [27.02, 84.9], [26.6, 85.7], [26.6, 86.3],
    [26.4, 87.0], [26.42, 87.3], [26.4, 88.0],
    // Darjeeling, Sikkim, Assam, Arunachal Pradesh
    [27.1, 88.0], [28.1, 88.1], [28.1, 88.65], [27.3, 88.9], [26.9, 89.0], [26.75, 89.5], [26.72, 90.0],
    [26.85, 91.0], [26.85, 92.0], [27.4, 91.6], [27.85, 91.6], [27.9, 92.5], [28.6, 93.5], [29.2, 94.7],
    [29.5, 96.2], [28.5, 97.4], [27.6, 97.2], [27.1, 96.2],
    // Nagaland, Manipur, Mizoram, Tripura, Meghalaya
    [26.6, 95.2], [25.5, 94.7], [24.2, 94.4], [24.0, 93.45], [23.0, 93.45], [22.0, 93.1], [21.9, 92.65],
    [22.9, 92.35], [23.7, 92.15], [23.0, 91.85], [22.95, 91.55], [23.6, 91.2], [23.85, 91.2], [24.2, 91.6],
    [24.4, 92.1], [24.9, 92.3], [25.15, 92.0], [25.15, 90.4], [25.15, 89.85],
    // West Bengal (Bangladesh border)
    [26.0, 89.75], [26.3, 89.0], [26.35, 88.5], [25.8, 88.2], [25.5, 88.4], [25.3, 88.95], [25.15, 88.85], [25.0, 88.4],
    [24.9, 88.15], [24.6, 88.1], [24.3, 88.7], [23.9, 88.75], [23.2, 88.75], [23.2, 88.95], [22.9, 88.9],
    [21.6, 89.05],
    // Bay of Bengal, round the Andaman & Nicobar Islands and back to Tamil Nadu
    [20.5, 88.5], [14.2, 94.3], [6.3, 94.3], [6.3, 92.5], [11.0, 80.6], [10.2, 80.0], [9.5, 79.5],
    [9.0, 79.45], [8.9, 78.8], [7.6, 77.6],
    // Arabian Sea, round Lakshadweep and up to Gujarat
    [7.9, 72.5], [12.2, 71.8], [18.0, 72.0], [20.4, 70.6], [21.8, 68.6], [22.6, 68.6],
];

export const INDIA_ZONE = {
    name: 'All India',
    zoneName: 'All India',
    country: 'India',
    serviceLocation: 'All India',
    unit: 'kilometer',
    // The longest promise the model allows; a country-wide zone cannot honestly say 10 minutes.
    etaMinutes: 120,
    isActive: true,
    coordinates: RING.map(([latitude, longitude]) => ({ latitude, longitude })),
};
