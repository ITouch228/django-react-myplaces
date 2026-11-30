import { leafletLicense, leafletScript, leafletStyle } from '../../node_modules/.cache/myplaces/leaflet';

export const mapDocument = `<!doctype html>
<html lang="ru">
<!-- ${leafletLicense} -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https://tile.openstreetmap.org;">
<style>
${leafletStyle}
html, body, #map { width: 100%; height: 100%; margin: 0; }
#map {
  background-color: #e8eef5;
  background-image: linear-gradient(#dce5f2 1px, transparent 1px),
    linear-gradient(90deg, #dce5f2 1px, transparent 1px);
  background-size: 28px 28px;
}
.place-pin { display: grid; place-items: center; }
.place-pin span {
  width: 27px; height: 27px; display: grid; place-items: center;
  background: #4263eb; color: #fff; border: 2px solid #fff;
  border-radius: 50% 50% 50% 5px; transform: rotate(-45deg);
  box-shadow: 0 3px 8px #20345555;
}
.place-pin b { transform: rotate(45deg); font: 700 14px system-ui; }
.place-pin.selected span { background: #203455; transform: rotate(-45deg) scale(1.18); }
.leaflet-control-attribution { padding: 2px 5px; }
.leaflet-control-attribution button {
  border: 0; padding: 2px; background: transparent; color: #203455; font: inherit;
}
</style>
</head>
<body>
<div id="map" aria-label="Карта сохранённых мест"></div>
<script>${leafletScript}</script>
<script>
const send = (type, data = {}) => window.ReactNativeWebView?.postMessage(JSON.stringify({ type, ...data }));
const map = L.map('map', { zoomControl: false, minZoom: 2, maxZoom: 19, worldCopyJump: true })
  .setView([20, 0], 2);
map.attributionControl.setPrefix(false);
const attribution = document.createElement('button');
attribution.type = 'button';
attribution.textContent = '© OpenStreetMap contributors';
attribution.addEventListener('click', () => send('attribution'));
map.attributionControl.getContainer().appendChild(attribution);

let loadedTiles = 0;
const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 })
  .on('loading', () => { loadedTiles = 0; })
  .on('tileload', () => { loadedTiles += 1; })
  .on('load', () => send('tiles', { available: loadedTiles > 0 }));
const markers = L.layerGroup().addTo(map);
let userMarker;
let markerData;
let selectedId;
let initialized = false;

function position() {
  const center = map.getCenter().wrap();
  const latitude = Math.min(90, Math.max(-90, center.lat));
  return { latitude, longitude: center.lng, zoom: map.getZoom() };
}

map.on('moveend', () => send('viewport', position()));
map.on('click', () => send('background'));

window.myPlacesMap = {
  sync(data) {
    markers.clearLayers();
    markerData = data.markers;
    selectedId = data.selectedId;
    for (const pin of markerData) {
      const icon = L.divIcon({
        className: pin.id === selectedId ? 'place-pin selected' : 'place-pin',
        // Only formatted numeric ratings or a static bullet enter the icon HTML.
        html: '<span><b>' + (pin.rating === null ? '•' : Math.round(pin.rating)) + '</b></span>',
        iconSize: [35, 35],
        iconAnchor: [17, 33]
      });
      L.marker([pin.latitude, pin.longitude], { icon, title: pin.name, alt: pin.name })
        .on('click', () => send('place', { id: pin.id }))
        .addTo(markers);
    }
    if (!initialized && data.ready) {
      initialized = true;
      if (data.viewport) {
        const { latitude, longitude, zoom } = data.viewport;
        map.setView([latitude, longitude], zoom, { animate: false });
      } else if (markerData.length === 1) {
        map.setView([markerData[0].latitude, markerData[0].longitude], 14);
      } else if (markerData.length > 1) {
        map.fitBounds(markerData.map(pin => [pin.latitude, pin.longitude]), {
          paddingTopLeft: [28, 85], paddingBottomRight: [28, 80], maxZoom: 15
        });
      }
      tiles.addTo(map);
    }
  },
  focus(data) {
    const point = [data.latitude, data.longitude];
    if (data.location) {
      userMarker?.remove();
      userMarker = L.circleMarker(point, {
        radius: 8, color: '#fff', weight: 3, fillColor: '#4263eb', fillOpacity: 1
      }).addTo(map);
    }
    map.setView(point, 16, { animate: data.animate ? undefined : false });
  },
  zoom({ delta, animate }) { map.setZoom(map.getZoom() + delta, { animate }); },
  pick() { send('point', position()); },
  retry() { tiles.redraw(); }
};
send('ready');
</script>
</body>
</html>`;
