import { useParams, Link } from "react-router-dom";
import { useState } from "react";
import { useProperty } from "@/hooks/useProperties";
import { useQueryClient } from "@tanstack/react-query";
import { propertiesApi } from "@/lib/api";
import NeighborhoodDashboard from "@/components/neighborhood/NeighborhoodDashboard";
import PriceHistoryChart from "@/components/property/PriceHistoryChart";
import MortgageTable from "@/components/property/MortgageTable";
import RatingTables from "@/components/property/RatingTables";
import PhotoViewer from "@/components/property/PhotoViewer";
import { fmt$, fmtNum, fmtStatus, fmtPropertyType } from "@/lib/utils";
import { ArrowLeft, ExternalLink } from "lucide-react";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <h2 className="font-semibold text-gray-800 mb-4">{title}</h2>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between py-1.5 border-b border-gray-50 last:border-0">
      <span className="text-sm text-gray-500">{label}</span>
      <span className="text-sm font-medium">{value ?? "—"}</span>
    </div>
  );
}

export default function PropertyPage() {
  const { id } = useParams<{ id: string }>();
  const { data: p, isLoading } = useProperty(Number(id));
  const qc = useQueryClient();

  // Offer price input state — initialised from saved value once property loads
  const [offerInput, setOfferInput] = useState<string>("");
  const [offerSaving, setOfferSaving] = useState(false);
  // Index of the photo open in the full-screen viewer (null = closed)
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  // Sync input when property first loads (or changes)
  const savedOffer = p?.offer_price;

  async function saveOffer() {
    if (!p) return;
    const parsed = offerInput.trim() ? parseInt(offerInput.replace(/,/g, ""), 10) : null;
    if (parsed !== null && (isNaN(parsed) || parsed <= 0)) return;
    setOfferSaving(true);
    try {
      await propertiesApi.setOffer(p.id, parsed);
      // Invalidate so the property (and comparison matrix) reflect new offer_price
      qc.invalidateQueries({ queryKey: ["property", p.id] });
      qc.invalidateQueries({ queryKey: ["comparison-matrix"] });
    } finally {
      setOfferSaving(false);
    }
  }

  function clearOffer() {
    setOfferInput("");
    if (p) {
      propertiesApi.setOffer(p.id, null).then(() => {
        qc.invalidateQueries({ queryKey: ["property", p.id] });
        qc.invalidateQueries({ queryKey: ["comparison-matrix"] });
      });
    }
  }


  if (isLoading) return <div className="h-64 bg-gray-100 rounded-xl animate-pulse" />;
  if (!p) return <p className="text-gray-500">Property not found.</p>;

  const photos = p.photos_json ? (JSON.parse(p.photos_json) as string[]) : [];

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <Link to="/" className="text-gray-500 hover:text-gray-700">
          <ArrowLeft size={18} />
        </Link>
        <div>
          <h1 className="text-lg font-semibold">{p.address}</h1>
          <p className="text-sm text-gray-500">{p.city}, {p.state} {p.zip}</p>
        </div>
        {p.zillow_url && (
          <a href={p.zillow_url} target="_blank" rel="noopener noreferrer" className="ml-auto text-blue-600 hover:underline flex items-center gap-1 text-sm">
            Zillow <ExternalLink size={13} />
          </a>
        )}
      </div>

      {/* Photos */}
      {photos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto mb-4 pb-1">
          {photos.slice(0, 8).map((url, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setViewerIndex(i)}
              className="relative shrink-0 rounded-lg overflow-hidden cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label={`View photo ${i + 1} full screen`}
            >
              <img src={url} alt="" className="h-40 w-60 object-cover hover:opacity-90 transition-opacity" />
              {i === 7 && photos.length > 8 && (
                <span className="absolute inset-0 bg-black/50 flex items-center justify-center text-white font-semibold text-lg">
                  +{photos.length - 8} more
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {viewerIndex !== null && photos.length > 0 && (
        <PhotoViewer
          photos={photos}
          index={viewerIndex}
          onIndexChange={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Property Details */}
        <div className="lg:col-span-2 space-y-4">
          <Section title="Listing">
            <Row label="List Price" value={fmt$(p.list_price)} />
            <Row label="Zestimate" value={fmt$(p.zestimate)} />
            <Row label="Price/sqft" value={p.price_per_sqft ? `$${Math.round(p.price_per_sqft).toLocaleString()}/sqft` : null} />
            <Row label="Status" value={fmtStatus(p.home_status)} />
            <Row label="Days on Market" value={p.days_on_market != null ? `${p.days_on_market} days` : null} />
            <Row label="MLS #" value={p.mls_number} />
          </Section>

          <Section title="Property Details">
            <Row label="Beds" value={p.bedrooms} />
            <Row label="Baths" value={p.bathrooms} />
            <Row label="Living Area" value={p.living_area ? fmtNum(p.living_area, " sqft") : null} />
            <Row label="Lot Size" value={p.lot_size ? fmtNum(p.lot_size, " sqft") : null} />
            <Row label="Year Built" value={p.year_built} />
            <Row label="Type" value={fmtPropertyType(p.property_type)} />
            <Row label="Stories" value={p.stories} />
            <Row label="Garage" value={p.garage_spaces != null ? `${p.garage_spaces} car` : null} />
            <Row label="Pool" value={p.has_pool != null ? (p.has_pool ? "Yes" : "No") : null} />
            <Row label="HOA Fee" value={p.hoa_fee != null ? `${fmt$(p.hoa_fee)}/mo` : null} />
          </Section>

          <Section title="Financials">
            <Row label="Annual Tax" value={fmt$(p.annual_tax)} />
            <Row label="Assessed Value" value={fmt$(p.assessed_value)} />
            <Row label="Land Value" value={fmt$(p.land_value)} />
            <Row label="Building Value" value={fmt$(p.building_value)} />
          </Section>

          {p.list_price && (
            <Section title="Monthly Payments">
              {/* Offer price input */}
              <div className="flex items-center gap-2 mb-4 pb-4 border-b border-gray-100">
                <span className="text-xs text-gray-500 shrink-0">Offer price:</span>
                <div className="relative flex-1 max-w-[180px]">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder={p.list_price.toLocaleString()}
                    value={offerInput || (savedOffer ? savedOffer.toLocaleString() : "")}
                    onChange={(e) => setOfferInput(e.target.value.replace(/[^0-9,]/g, ""))}
                    onKeyDown={(e) => e.key === "Enter" && saveOffer()}
                    className="w-full pl-6 pr-2 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-300"
                  />
                </div>
                <button
                  onClick={saveOffer}
                  disabled={offerSaving}
                  className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {offerSaving ? "Saving…" : "Save"}
                </button>
                {savedOffer && (
                  <button
                    onClick={clearOffer}
                    className="text-xs text-gray-400 hover:text-red-500"
                  >
                    Clear
                  </button>
                )}
                {savedOffer && (
                  <span className="text-xs text-blue-600 font-medium">
                    ✓ {fmt$(savedOffer)} saved
                  </span>
                )}
              </div>

              <MortgageTable key={p.id} listPrice={p.list_price} offerPrice={savedOffer} annualTax={p.annual_tax} hoaFee={p.hoa_fee} />
            </Section>
          )}

          <Section title="Our Ratings">
            <RatingTables propertyId={p.id} />
          </Section>

          {p.price_history.length > 0 && (
            <Section title="Price History">
              <PriceHistoryChart history={p.price_history} />
            </Section>
          )}

          {p.description && (
            <Section title="Description">
              <p className="text-sm text-gray-600 leading-relaxed">{p.description}</p>
            </Section>
          )}
        </div>

        {/* Right: Neighborhood */}
        <div className="space-y-4">
          <Section title="Neighborhood">
            {p.parcel_id && (
              <a
                href={`https://polaris3g.mecklenburgcountync.gov/pid/${encodeURIComponent(p.parcel_id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="-mt-2 mb-4 text-blue-600 hover:underline flex items-center gap-1 text-sm"
              >
                View parcel {p.parcel_id} in county records (POLARIS) <ExternalLink size={13} />
              </a>
            )}
            <NeighborhoodDashboard propertyId={p.id} schools={p.schools} />
          </Section>
        </div>
      </div>
    </div>
  );
}
