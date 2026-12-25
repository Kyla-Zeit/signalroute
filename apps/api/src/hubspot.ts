import type { Lead } from "@signalroute/core";

type HubSpotContact = {
  id: string;
  properties?: Record<string, string | null | undefined>;
};

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  "Content-Type": "application/json"
});

export async function fetchHubSpotContact(objectId: string): Promise<HubSpotContact | null> {
  const token = process.env.HUBSPOT_ACCESS_TOKEN;
  if (!token) return null;

  const props = ["firstname", "lastname", "email", "jobtitle", "company", "country", "website"];
  const response = await fetch(
    `https://api.hubapi.com/crm/v3/objects/contacts/${encodeURIComponent(objectId)}?properties=${props.join(",")}`,
    { headers: headers(token) }
  );
  if (!response.ok) throw new Error(`HubSpot contact fetch failed: ${response.status}`);
  return await response.json() as HubSpotContact;
}

export async function syncLeadToHubSpot(lead: Lead): Promise<{ mode: "mock" | "live"; ok: boolean; detail: string }> {
  const token = process.env.HUBSPOT_ACCESS_TOKEN;
  if (!token) return { mode: "mock", ok: true, detail: "Mock CRM write-back recorded locally. No external system was contacted, and no message was sent." };

  const search = await fetch("https://api.hubapi.com/crm/v3/objects/contacts/search", {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({
      filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: lead.email }] }],
      properties: ["email"],
      limit: 1
    })
  });
  if (!search.ok) throw new Error(`HubSpot search failed: ${search.status}`);

  const payload = await search.json() as { results?: Array<{ id: string }> };
  const id = payload.results?.[0]?.id;
  if (!id) return { mode: "live", ok: false, detail: "No matching HubSpot contact was found." };

  const lifecycle = lead.priority === "high" ? "salesqualifiedlead" : "lead";
  const update = await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${id}`, {
    method: "PATCH",
    headers: headers(token),
    body: JSON.stringify({ properties: { lifecyclestage: lifecycle } })
  });

  return {
    mode: "live",
    ok: update.ok,
    detail: update.ok
      ? `HubSpot lifecycle stage updated to ${lifecycle}.`
      : `HubSpot update failed with status ${update.status}.`
  };
}
