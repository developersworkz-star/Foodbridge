import { Link } from "react-router-dom";
import { CONTACT, LAW, OPERATOR } from "@/lib/legal";
import { LegalLayout, UL, type LegalSection } from "./LegalLayout";

const sections: LegalSection[] = [
  { id: "accept", title: "Agreeing to these terms", body: (<>
    <p>By creating an account or using FoodBridge you agree to these Terms and to our <Link to="/privacy" className="font-semibold text-brand hover:underline">Privacy Policy</Link>. If you don't agree, please don't use the service.</p>
    <p>You must be 18 or over. If you sign up for an organisation, you confirm you are allowed to act for it.</p></>) },
  { id: "service", title: "What FoodBridge is, and isn't", body: (<>
    <p>FoodBridge is a platform that helps donors, NGOs, volunteers and consumers find each other. <strong>FoodBridge is not a food business and is not a party to any donation, sale or delivery.</strong> We don't prepare, inspect, store, transport, certify or guarantee food, and we don't employ volunteers.</p>
    <p>The service is provided as a free, early-stage product. It may change, be interrupted, or be slow (for example while a free server wakes up).</p></>) },
  { id: "accounts", title: "Accounts and verification", body: (<UL>
    <li>Give accurate information and keep your sign-in details secure. You are responsible for what happens under your account.</li>
    <li>Donors and NGOs are reviewed by an admin before they can post or request food. Approval is a limited check, not an endorsement, inspection or guarantee of quality or safety.</li>
    <li>We may refuse, suspend or remove an account, listing or report outcome to protect people, the platform, or to follow the law.</li></UL>) },
  { id: "donors", title: "If you donate or sell food", body: (<UL>
    <li>You are responsible for the safety and quality of the food and for following the food-safety, licensing and labelling laws that apply to you (for example food-safety licensing requirements where they apply).</li>
    <li>Describe the food accurately: what it is, when it was prepared, when it expires, how to store it, and the allergens it contains. Never list food that is unsafe, spoiled or past its expiry.</li>
    <li>Only list food you can hand over at the stated time and place, honour approved requests, and cancel or update promptly if something changes.</li>
    <li>You set any price. FoodBridge doesn't process payments; the price is settled directly at pickup.</li>
    <li>You keep ownership of your content (text and photos) and give us permission to show it on the platform so the service can work.</li></UL>) },
  { id: "recipients", title: "If you receive or buy food", body: (<UL>
    <li>Read the details, check the food on collection, and decide for yourself whether it is safe to eat. Food information comes from donors and is not verified by FoodBridge.</li>
    <li>Collect on time or cancel early. Don't request more than you can use.</li>
    <li>NGOs must use donated food for the people they serve and must not resell free donations.</li>
    <li>Consumers pay the donor directly at pickup. FoodBridge isn't responsible for refunds.</li></UL>) },
  { id: "volunteers", title: "If you volunteer", body: (<UL>
    <li>Volunteers act independently and are not employees or agents of FoodBridge, donors or NGOs.</li>
    <li>Accept only pickups you can complete, handle food hygienically and keep it safe in transit, obey traffic laws, and confirm each step honestly.</li>
    <li>FoodBridge doesn't provide insurance for volunteers or for the food.</li></UL>) },
  { id: "conduct", title: "What isn't allowed", body: (<UL>
    <li>Posting fake, misleading, unsafe or unlawful listings or photos.</li>
    <li>Harassing, discriminating against or threatening anyone; sharing someone's contact details or location beyond what a pickup needs.</li>
    <li>Creating accounts to evade a suspension, impersonating others, or claiming food you don't intend to collect.</li>
    <li>Scraping, attacking, probing or overloading the service, or trying to bypass its security.</li>
    <li>Reselling food that was donated for free.</li></UL>) },
  { id: "reports", title: "Reports and moderation", body: (<p>Anyone can report a listing, an account or a request from inside the app. Admins review reports and may remove listings, cancel related requests and pickups, suspend accounts, or take no action. We try to be fair, but we don't promise to act on every report or to respond within a set time. If food could be unsafe right now, don't eat it.</p>) },
  { id: "ai", title: "Forecasts and scores", body: (<p>Forecasts, NGO match scores and risk scores are informational aids, not safety checks and not guarantees. The forecasting models are currently trained mostly on synthetic data and are labelled that way. Don't rely on them for decisions about food safety.</p>) },
  { id: "liability", title: "Disclaimers and limits of liability", body: (<>
    <p>FoodBridge is provided "as is" and "as available". To the fullest extent the law allows, we are not responsible for the condition, safety or quality of any food, for illness or loss arising from food exchanged through the platform, for what users do or fail to do, for missed or late pickups, or for downtime or loss of data.</p>
    <p>To the extent the law allows, our total liability to you for any claim relating to the service is limited to the amount you paid us for it, which is zero for a free service. Nothing in these Terms limits liability that cannot be limited by law, including for death or personal injury caused by negligence, or for fraud.</p></>) },
  { id: "ending", title: "Ending your use", body: (<p>You can stop using FoodBridge and delete your account at any time (Account, then Delete my account). We may suspend or end access if you break these Terms or put others at risk. Sections that by their nature should continue (such as liability limits) survive.</p>) },
  { id: "law", title: "Governing law and disputes", body: (<p>These Terms are governed by the law and courts of: <strong>{LAW}</strong>. Please contact us first at {CONTACT} so we can try to resolve any problem informally.</p>) },
  { id: "changes", title: "Changes and contact", body: (<p>We may update these Terms. If a change matters, we will update the date and version and tell you in the app; continuing to use FoodBridge after that means you accept the new Terms. Questions: {CONTACT}. Operator: {OPERATOR}.</p>) },
];

export default function Terms() {
  return <LegalLayout title="Terms of Service" other={{ to: "/privacy", label: "Privacy Policy" }}
    intro={<p>These Terms are the rules for using FoodBridge. Please read them. The most important points: FoodBridge only connects people, donors are responsible for food safety, and everyone should check food before eating it.</p>}
    sections={sections} />;
}
