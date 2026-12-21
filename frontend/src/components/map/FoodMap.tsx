import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, type ReactNode } from "react";
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import type { LatLng } from "@/types";

export type PinKind = "listing" | "ngo" | "donor" | "me" | "pickup" | "dropoff";
export interface MapPin { id: string; lat: number; lng: number; kind: PinKind; title: string; subtitle?: string; popup?: ReactNode }

const COLORS: Record<PinKind, string> = {
  listing: "#166534", ngo: "#2563EB", donor: "#F59E0B", me: "#1F2937", pickup: "#166534", dropoff: "#2563EB",
};
const icons = new Map<PinKind, L.DivIcon>();
function iconFor(kind: PinKind) {
  let i = icons.get(kind);
  if (!i) {   // CSS-only pins: no image assets to break under bundlers
    i = L.divIcon({
      className: "",
      html: `<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:${COLORS[kind]};transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45)"></div>`,
      iconSize: [26, 26], iconAnchor: [13, 26], popupAnchor: [0, -24],
    });
    icons.set(kind, i);
  }
  return i;
}

function View({ center, zoom, fit }: { center: LatLng; zoom: number; fit?: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (fit && fit.length > 1) map.fitBounds(L.latLngBounds(fit), { padding: [36, 36], maxZoom: 15 });
    else map.setView([center.lat, center.lng], zoom);
  }, [map, center.lat, center.lng, zoom, fit]);
  return null;
}

/** OpenStreetMap tiles via Leaflet. Please keep usage light and keep the attribution (OSM tile policy). */
export function FoodMap({ pins, center, zoom = 12, route, radiusKm, height = 420, fit }: {
  pins: MapPin[]; center: LatLng; zoom?: number; route?: [number, number][] | null; radiusKm?: number | null; height?: number; fit?: [number, number][];
}) {
  return (
    <div className="isolate overflow-hidden rounded-2xl border border-line" style={{ height }}>
      <MapContainer center={[center.lat, center.lng]} zoom={zoom} scrollWheelZoom style={{ height: "100%", width: "100%" }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <View center={center} zoom={zoom} fit={fit} />
        {radiusKm ? <Circle center={[center.lat, center.lng]} radius={radiusKm * 1000} pathOptions={{ color: "#166534", weight: 1, fillOpacity: 0.05 }} /> : null}
        {route && route.length > 1 && <Polyline positions={route} pathOptions={{ color: "#2563EB", weight: 5, opacity: 0.8 }} />}
        {pins.map((p) => (
          <Marker key={`${p.kind}-${p.id}`} position={[p.lat, p.lng]} icon={iconFor(p.kind)}>
            <Popup>{p.popup ?? <div><strong>{p.title}</strong>{p.subtitle && <div className="text-xs">{p.subtitle}</div>}</div>}</Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
