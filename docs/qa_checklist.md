# Manual QA checklist (end to end)

Use four accounts (donor, NGO, volunteer, consumer) plus an admin, in separate browser profiles or private windows. Tick each row; note the row number and what you saw if something differs.

## Accounts and legal
| # | Do | Expect |
|---|---|---|
| 1 | Open the home page | all sections load; footer shows Privacy Policy and Terms of Service |
| 2 | Open `/privacy` and `/terms` | readable pages with a contents list; an amber "template, not legal advice" notice |
| 3 | Try to sign up without ticking the consent box | blocked with "You need to accept…" |
| 4 | Sign up as each role (donor and NGO: fill the optional registration number) | account created; donor and NGO show "waiting for admin review" |
| 5 | Sign in with Google | works; a new Google user is asked to finish their profile |

## Admin
| # | Do | Expect |
|---|---|---|
| 6 | Admin: Verifications, approve the donor and NGO | banners disappear for them within seconds; they're notified |
| 7 | Admin: Overview | counts reflect what you've done; audit list shows your approvals |

## Food flow
| # | Do | Expect |
|---|---|---|
| 8 | Donor: New listing with photo, allergens, "Locate on map" | listing appears under My listings with a live countdown |
| 9 | Donor: Insights, forecast and record a day | forecast labelled "Trained on synthetic data"; recorded day appears |
| 10 | NGO: Organisation (location, pickup hours); Find food, Recommended | % match and reason on the card; bell shows "Matching donation available" |
| 11 | NGO: Map | pins, radius slider, route estimate |
| 12 | NGO: request; donor approves | NGO sees Approved and pickup details; a second NGO asking too much gets "Only N servings left" |
| 13 | Volunteer: location and availability; open Pickups; accept; confirm pickup; confirm delivery | each step notifies donor and NGO |
| 14 | NGO: Confirm received | Completed; donor overview counts a successful pickup |
| 15 | Consumer: reserve a discounted listing; donor marks handed over | instant reservation, then Completed |
| 16 | NGO: "We'll collect it ourselves" on another request; donor marks handed over | completes with no volunteer |

## Safety and admin tools
| # | Do | Expect |
|---|---|---|
| 17 | NGO or consumer: Report this listing (Food safety) | thanks message; reporting again says already reported |
| 18 | Admin: Reports, Remove the listing, Resolve | listing vanishes from discovery; donor and requesters notified; reporter told |
| 19 | Admin: Users, suspend a test consumer | they can't sign in; reactivate restores |
| 20 | Admin: Pickups, Suspicious activity, Analytics | pickups listed; signals normally empty; analytics show the completed pickups with the "estimate" label |

## Privacy
| # | Do | Expect |
|---|---|---|
| 21 | Account, Download my data | a JSON file with your profile, listings, requests, history |
| 22 | Account, Delete my account while you have a live listing or open request | refused with what to finish first |
| 23 | Finish or cancel those, then delete | signed out; the account can't sign in; names on old records show "Deleted account" |

## Performance and resilience
| # | Do | Expect |
|---|---|---|
| 24 | Reload the landing page with the browser Network tab open | the first load doesn't fetch charts or map code (they load when you open those pages) |
| 25 | Stop the backend, use the site | clear error messages, no blank page |
| 26 | Phone-width window (F12, device toolbar) | navigation, forms and tables remain usable |
