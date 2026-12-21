import { Link } from "react-router-dom";
import { CONTACT, OPERATOR } from "@/lib/legal";
import { LegalLayout, Table, UL, type LegalSection } from "./LegalLayout";

const sections: LegalSection[] = [
  { id: "who", title: "Who we are", body: (<>
    <p>FoodBridge is operated by <strong>{OPERATOR}</strong> ("we", "us"). For privacy questions, data requests or complaints, write to <strong>{CONTACT}</strong>.</p>
    <p>FoodBridge connects food donors (restaurants, bakeries, shops, event organisers), NGOs and charities, volunteers and consumers, so surplus food is eaten instead of thrown away.</p></>) },
  { id: "collect", title: "What we collect", body: (<>
    <Table head={["What", "Examples", "Notes"]} rows={[
      ["Account", "Name, email address, optional phone number, the role you chose", "Email-and-password sign-in is handled by Firebase Authentication: we never see your password. With Google sign-in we receive the name and email on your Google profile."],
      ["Organisation details (donors and NGOs)", "Organisation name and type, street address, city, optional registration or licence number, optional website", "Used by admins to check an organisation before it can post or request food."],
      ["Location", "Coordinates found from an address you type, or your current position if you press “Use my current location”", "Your exact point is stored privately. Other people only see a point rounded to about 1 km."],
      ["Food activity", "Listings (food, quantity, times, storage, allergens, price, optional photo, pickup address and instructions), requests and reservations, notes you write, and the steps of each pickup (accepted, picked up, delivered) with times", "Photos are stored in our database. Don't include people or personal details in photos."],
      ["Records you choose to add", "Daily numbers: meals prepared, sold, donated, discounted, thrown away", "Optional. They power your forecasts."],
      ["Records created automatically", "Requests per city and food type, how each listing ended, completed-donation records (kilograms, servings, food type, city, month)", "Used for statistics and to improve forecasts."],
      ["Messages", "In-app notifications; a device token if you turn on push notifications", "You can turn push off in your browser at any time."],
      ["Reports and moderation", "Reports or complaints you file, and admin decisions about accounts, listings and reports", "Admin actions are logged."],
      ["Technical", "IP address and request logs at our hosting providers (used for security and rate limiting); in your browser: your sign-in session, your light/dark choice, and a short-lived cache of address searches", "We don't use advertising or analytics trackers."],
    ]} />
    <p><strong>What we do not collect:</strong> payment card or bank details (any price is paid directly to the donor at pickup, not through FoodBridge), continuous tracking of your movements, your contacts, or advertising identifiers.</p></>) },
  { id: "why", title: "Why we use it", body: (<UL>
    <li><strong>To run the service you asked for</strong>: accounts, listings, matching, requests, pickups, notifications.</li>
    <li><strong>To keep people and food safe</strong>: verifying organisations, handling reports, removing unsafe listings, spotting misuse, rate limiting.</li>
    <li><strong>To improve forecasts and statistics</strong>: using the records described above.</li>
    <li><strong>To meet legal duties</strong>, if a law or authority requires it.</li></UL>) },
  { id: "see", title: "Who can see what", body: (<>
    <Table head={["Who", "What they can see"]} rows={[
      ["Other signed-in people", "Organisation or display name, organisation type, a location rounded to about 1 km, and listing details (food, quantity, times, allergens, price, photo). Not your exact address, phone number or email."],
      ["The other side of an approved request", "Your name, phone number and exact pickup or drop-off address, so the food can change hands."],
      ["A volunteer who accepted a pickup", "The donor's and the NGO's names, addresses and phone numbers for that pickup. Donors and NGOs see the volunteer's name and phone."],
      ["Admins", "Account and organisation details (including the evidence you gave), listings, requests, pickups and reports, so they can verify, moderate and keep the platform safe. Their actions are logged."],
      ["Everyone else", "Nothing. We don't sell personal data."],
    ]} /></>) },
  { id: "providers", title: "Services we use", body: (<>
    <Table head={["Service", "What it receives", "Why"]} rows={[
      ["Google Firebase (Authentication, Cloud Firestore, Cloud Messaging)", "Your account and everything described above", "Sign-in, our database, and push notifications. Data lives in the region the operator selected."],
      ["Website and server hosting providers", "Technical logs, including IP address", "Serving the website and the API."],
      ["OpenStreetMap (map tiles)", "Your IP address and the map area you view", "Showing maps. Requested by your browser."],
      ["Nominatim (OpenStreetMap address search)", "The address text you search for, and your IP address", "Turning an address into a point on the map. Only when you press a search or locate button. Requested by your browser."],
      ["OSRM (route estimates)", "The start and end points of a route you ask for", "Estimating distance and driving time. Requested by your browser."],
      ["Open-Meteo (weather)", "Approximate coordinates (3 decimals) and dates. No names", "Weather for forecasts. Requested by our server."],
      ["Google Fonts", "Your IP address", "Loading the fonts used on the website."],
    ]} />
    <p>These providers have their own privacy policies. We choose them to keep the service free to run and don't send them more than they need.</p></>) },
  { id: "ai", title: "Forecasts and scores", body: (<>
    <p>FoodBridge shows forecasts of leftover food and local demand, NGO match scores and a food-waste risk score. The forecasts use the daily numbers you record, the weekday, weather and platform-wide patterns. <strong>Right now the forecasting models are trained mostly on synthetic (simulated) data, and every result says so.</strong> NGO matching and the waste-risk score are transparent rule-based scores, not machine learning.</p>
    <p>These tools inform people; they don't make decisions that have legal or similarly significant effects on you. Approvals, removals and suspensions are made by people. Numbers you record may be used to improve forecasts for all users, but are never shown to other users.</p></>) },
  { id: "retention", title: "How long we keep data, and deleting your account", body: (<>
    <p>We keep your data while your account is active. You can delete your account yourself: <strong>Account, then Delete my account</strong>. When you do, we:</p>
    <UL>
      <li>delete your profile, private details, notifications and recorded history, and your sign-in;</li>
      <li>remove pickup addresses, descriptions and photos from your listings;</li>
      <li>replace your name on records other people also rely on (listings, requests, pickups, reports) with "Deleted account";</li>
      <li>keep completed-donation records without personal details so platform totals stay accurate, and the log of admin actions.</li></UL>
    <p>Deletion is blocked while you have live listings, open requests or accepted pickups, so nobody is left waiting. Our service providers may keep copies in backups for a limited time under their own policies.</p></>) },
  { id: "rights", title: "Your choices and rights", body: (<>
    <UL>
      <li><strong>Access:</strong> Account, then <strong>Download my data</strong> gives you a file with everything we hold about you.</li>
      <li><strong>Deletion:</strong> as described above.</li>
      <li><strong>Correction:</strong> edit your organisation, availability and contact details in the app; for anything else, contact us.</li>
      <li><strong>Notifications and location:</strong> turn off push in your browser; you choose when to share your location.</li>
      <li><strong>Questions and complaints:</strong> contact {CONTACT}. You may also complain to your local data protection authority.</li></UL>
    <p>Your rights depend on where you live.</p></>) },
  { id: "security", title: "Security", body: (<p>Traffic uses HTTPS. Database access is limited by security rules and by role checks on our server; private details are kept apart from public profiles; requests are rate limited; and admin actions are logged. No system is perfectly secure. If you find a problem, please tell us at {CONTACT}.</p>) },
  { id: "children", title: "Age", body: (<p>FoodBridge is for people aged 18 and over. Please don't create an account if you are younger.</p>) },
  { id: "transfers", title: "Where data is processed", body: (<p>Our database is hosted with Google Firebase in the region chosen by the operator, and our providers may process data in other countries. Where the law requires safeguards for such transfers, we rely on our providers' standard arrangements.</p>) },
  { id: "changes", title: "Changes to this policy", body: (<p>If we change this policy in a way that matters, we will update the date and version above and tell you in the app. The latest version is always at this address. See also our <Link to="/terms" className="font-semibold text-brand hover:underline">Terms of Service</Link>.</p>) },
];

export default function Privacy() {
  return <LegalLayout title="Privacy Policy" other={{ to: "/terms", label: "Terms of Service" }}
    intro={<p>This policy explains what personal data FoodBridge collects, why, who can see it, who we share it with, and the choices you have. We have tried to describe exactly what the app does, in plain language.</p>}
    sections={sections} />;
}
