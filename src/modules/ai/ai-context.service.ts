import { BLOOD_GROUPS, DONOR_AVAILABILITY } from "../../constants/blood-groups";
import {
  DonationRecordModel,
  VERIFICATION_STATUSES,
} from "../donation-history/donation-record.model";
import {
  BloodDonationRequestModel,
  REQUEST_STATUSES,
} from "../donations/donation-request.model";
import { DonorProfileModel } from "../donor/donor.model";

const KNOWN_DISTRICTS = [
  "dhaka",
  "chattogram",
  "chittagong",
  "sylhet",
  "rajshahi",
  "khulna",
  "barishal",
  "rangpur",
  "mymensingh",
  "cumilla",
  "gazipur",
  "narayanganj",
] as const;

export function extractBloodGroupFromText(text: string): string | null {
  const normalized = text.toUpperCase();
  for (const bg of BLOOD_GROUPS) {
    const escaped = bg.replace("+", "\\+");
    const regex = new RegExp(`(?:^|[^A-Z])${escaped}(?:$|[^A-Z+-])`);
    if (regex.test(normalized)) {
      return bg;
    }
  }
  return null;
}

export function extractDistrictFromText(text: string): string | null {
  const lower = text.toLowerCase();
  for (const district of KNOWN_DISTRICTS) {
    if (lower.includes(district)) {
      return district === "chittagong" ? "Chattogram" : district.charAt(0).toUpperCase() + district.slice(1);
    }
  }
  return null;
}

/**
 * Retrieves ONLY minimal, approved, privacy-safe HemoLink context relevant to the user's message.
 * Never exposes emails, phone numbers, exact addresses, passwords, tokens, or other users' private records.
 */
export async function buildApprovedHemoLinkContext(
  userId: string,
  userMessage: string
): Promise<string> {
  const lower = userMessage.toLowerCase();
  const bloodGroup = extractBloodGroupFromText(userMessage);
  const district = extractDistrictFromText(userMessage);

  const sections: string[] = [];

  // 1. Donor availability summary (counts only — zero PII)
  if (
    bloodGroup ||
    lower.includes("donor") ||
    lower.includes("available") ||
    lower.includes("find")
  ) {
    const donorFilter: Record<string, unknown> = {
      availability: DONOR_AVAILABILITY.AVAILABLE,
    };
    if (bloodGroup) {
      donorFilter.bloodGroup = bloodGroup;
    }

    const availableCount = await DonorProfileModel.countDocuments(donorFilter);
    const label = bloodGroup ? `available ${bloodGroup}` : "available";
    sections.push(
      `Public donor availability: Currently ${availableCount} ${label} donor profile(s) are marked available on HemoLink (direct user to /search to filter by blood group and district).`
    );
  }

  // 2. Public blood request summaries (hospital, district, blood group, units — zero personal contact details)
  if (
    lower.includes("request") ||
    lower.includes("urgent") ||
    lower.includes("need") ||
    bloodGroup ||
    district
  ) {
    const reqFilter: Record<string, unknown> = {
      status: { $in: [REQUEST_STATUSES.PENDING, REQUEST_STATUSES.IN_PROGRESS] },
    };
    if (bloodGroup) reqFilter.bloodGroup = bloodGroup;
    if (district) {
      reqFilter.district = new RegExp(
        district.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );
    }

    const publicRequests = await BloodDonationRequestModel.find(reqFilter)
      .sort({ createdAt: -1 })
      .limit(5)
      .select("bloodGroup unitsRequired hospitalName district status donationDate")
      .lean();

    if (publicRequests.length > 0) {
      const lines = publicRequests.map((r) => {
        const dateStr = r.donationDate
          ? new Date(r.donationDate).toISOString().slice(0, 10)
          : "unspecified";
        return `- ${r.bloodGroup} (${r.unitsRequired} unit(s)) at ${r.hospitalName}, ${r.district} — status: ${r.status}, needed: ${dateStr}`;
      });
      sections.push(
        `Matching active public blood requests (direct user to /donation-requests for full details):\n${lines.join("\n")}`
      );
    } else if (bloodGroup || district) {
      sections.push(
        `Matching active public blood requests: No active requests matched ${[bloodGroup, district].filter(Boolean).join(" in ")}.`
      );
    }
  }

  // 3. Authenticated user's OWN request count & donation history summary
  if (
    lower.includes("my request") ||
    lower.includes("my donation") ||
    lower.includes("my history") ||
    lower.includes("eligible") ||
    lower.includes("last donation")
  ) {
    const [myRequestsCount, myVerifiedDonations] = await Promise.all([
      BloodDonationRequestModel.countDocuments({ requesterId: userId }),
      DonationRecordModel.find({
        donorId: userId,
        verificationStatus: VERIFICATION_STATUSES.VERIFIED,
      })
        .sort({ donationDate: -1 })
        .limit(3)
        .select("donationDate district unitsDonated")
        .lean(),
    ]);

    sections.push(
      `Your account summary: You have created ${myRequestsCount} blood donation request(s) (/dashboard/requests) and have ${myVerifiedDonations.length > 0 ? myVerifiedDonations.length + " recent verified donation record(s)" : "no verified donation records shown yet"} (/dashboard/donations).`
    );

    if (myVerifiedDonations[0]?.donationDate) {
      const lastDate = new Date(myVerifiedDonations[0].donationDate)
        .toISOString()
        .slice(0, 10);
      sections.push(
        `Your most recent verified donation date on record is ${lastDate}. Remind the user that final eligibility is always determined by a qualified healthcare professional or blood bank.`
      );
    }
  }

  if (sections.length === 0) {
    return "";
  }

  return `[Approved HemoLink Context]\n${sections.join("\n\n")}\n[End Context]`;
}
