import { connectDB } from "../../config/database";
import { BLOOD_GROUPS, DONOR_AVAILABILITY } from "../../constants/blood-groups";
import { AppError } from "../../utils/appError";
import {
  DonationRecordModel,
  VERIFICATION_STATUSES,
} from "../donation-history/donation-record.model";
import {
  BloodDonationRequestModel,
  REQUEST_STATUSES,
} from "../donations/donation-request.model";
import { DonorProfileModel } from "../donor/donor.model";
import { ApplicationProfileModel } from "../profile/profile.model";
import {
  buildReportPdfBuffer,
  type PdfMetricRow,
  type PdfTableSection,
} from "./pdf-generator";
import type { ReportCategory, ReportFilterInput } from "./reports.validation";

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildDateRangeFilter(
  startDate?: string,
  endDate?: string
): Record<string, Date> | null {
  if (!startDate && !endDate) return null;
  const range: Record<string, Date> = {};
  if (startDate) {
    const d = new Date(startDate);
    d.setUTCHours(0, 0, 0, 0);
    range.$gte = d;
  }
  if (endDate) {
    const d = new Date(endDate);
    d.setUTCHours(23, 59, 59, 999);
    range.$lte = d;
  }
  return range;
}

function buildRequestFilter(filters: ReportFilterInput): Record<string, unknown> {
  const match: Record<string, unknown> = {};
  const dateRange = buildDateRangeFilter(filters.startDate, filters.endDate);
  if (dateRange) match.createdAt = dateRange;
  if (filters.bloodGroup) match.bloodGroup = filters.bloodGroup;
  if (filters.status) match.status = filters.status;
  if (filters.district) {
    match.district = new RegExp(escapeRegex(filters.district), "i");
  }
  return match;
}

async function buildDonorFilter(
  filters: ReportFilterInput
): Promise<Record<string, unknown>> {
  const match: Record<string, unknown> = {};
  const dateRange = buildDateRangeFilter(filters.startDate, filters.endDate);
  if (dateRange) match.createdAt = dateRange;
  if (filters.bloodGroup) match.bloodGroup = filters.bloodGroup;
  if (filters.district) {
    const profiles = await ApplicationProfileModel.find({
      district: new RegExp(escapeRegex(filters.district), "i"),
    })
      .select("userId")
      .lean();
    match.userId = { $in: profiles.map((p) => p.userId) };
  }
  return match;
}

function buildDonationFilter(filters: ReportFilterInput): Record<string, unknown> {
  const match: Record<string, unknown> = {};
  const dateRange = buildDateRangeFilter(filters.startDate, filters.endDate);
  if (dateRange) match.donationDate = dateRange;
  if (filters.district) {
    match.district = new RegExp(escapeRegex(filters.district), "i");
  }
  return match;
}

export function formatFiltersSummary(filters: ReportFilterInput): string {
  const parts: string[] = [];
  if (filters.startDate) parts.push(`From ${filters.startDate}`);
  if (filters.endDate) parts.push(`To ${filters.endDate}`);
  if (filters.bloodGroup) parts.push(`Blood: ${filters.bloodGroup}`);
  if (filters.district) parts.push(`District: ${filters.district}`);
  if (filters.status) parts.push(`Status: ${filters.status}`);
  return parts.length > 0 ? parts.join(" | ") : "All time (no filters)";
}

export async function getReportsOverview(filters: ReportFilterInput) {
  const conn = await connectDB();
  const db = conn.connection.db;
  if (!db) throw new AppError("Database unavailable.", 503);

  const reqMatch = buildRequestFilter(filters);
  const donorMatch = await buildDonorFilter(filters);
  const donationMatch = buildDonationFilter(filters);

  const userMatch: Record<string, unknown> = {};
  const userDateRange = buildDateRangeFilter(filters.startDate, filters.endDate);
  if (userDateRange) userMatch.createdAt = userDateRange;

  const [
    totalUsers,
    totalDonors,
    availableDonors,
    totalRequests,
    pendingRequests,
    inProgressRequests,
    doneRequests,
    canceledRequests,
    verifiedDonations,
    pendingDonations,
    rejectedDonations,
  ] = await Promise.all([
    db.collection("user").countDocuments(userMatch),
    DonorProfileModel.countDocuments(donorMatch),
    DonorProfileModel.countDocuments({
      ...donorMatch,
      availability: DONOR_AVAILABILITY.AVAILABLE,
    }),
    BloodDonationRequestModel.countDocuments(reqMatch),
    BloodDonationRequestModel.countDocuments({
      ...reqMatch,
      status: REQUEST_STATUSES.PENDING,
    }),
    BloodDonationRequestModel.countDocuments({
      ...reqMatch,
      status: REQUEST_STATUSES.IN_PROGRESS,
    }),
    BloodDonationRequestModel.countDocuments({
      ...reqMatch,
      status: REQUEST_STATUSES.DONE,
    }),
    BloodDonationRequestModel.countDocuments({
      ...reqMatch,
      status: REQUEST_STATUSES.CANCELED,
    }),
    // Only genuinely verified donation records count as completed donations
    DonationRecordModel.countDocuments({
      ...donationMatch,
      verificationStatus: VERIFICATION_STATUSES.VERIFIED,
    }),
    DonationRecordModel.countDocuments({
      ...donationMatch,
      verificationStatus: VERIFICATION_STATUSES.PENDING,
    }),
    DonationRecordModel.countDocuments({
      ...donationMatch,
      verificationStatus: VERIFICATION_STATUSES.REJECTED,
    }),
  ]);

  return {
    totalUsers,
    totalDonors,
    availableDonors,
    totalRequests,
    pendingRequests,
    acceptedRequests: inProgressRequests,
    fulfilledRequests: doneRequests,
    canceledRequests,
    verifiedDonations,
    pendingDonations,
    rejectedDonations,
  };
}

export async function getBloodGroupAnalytics(filters: ReportFilterInput) {
  await connectDB();
  const donorMatch = await buildDonorFilter(filters);
  const reqMatch = buildRequestFilter(filters);

  const [donorCounts, requestCounts] = await Promise.all([
    DonorProfileModel.aggregate<{ _id: string; count: number; available: number }>([
      { $match: donorMatch },
      {
        $group: {
          _id: "$bloodGroup",
          count: { $sum: 1 },
          available: {
            $sum: {
              $cond: [{ $eq: ["$availability", DONOR_AVAILABILITY.AVAILABLE] }, 1, 0],
            },
          },
        },
      },
    ]),
    BloodDonationRequestModel.aggregate<{ _id: string; count: number }>([
      { $match: reqMatch },
      { $group: { _id: "$bloodGroup", count: { $sum: 1 } } },
    ]),
  ]);

  const donorMap = new Map(donorCounts.map((d) => [d._id, d]));
  const reqMap = new Map(requestCounts.map((r) => [r._id, r.count]));

  return BLOOD_GROUPS.map((bg) => ({
    bloodGroup: bg,
    donors: donorMap.get(bg)?.count ?? 0,
    availableDonors: donorMap.get(bg)?.available ?? 0,
    requests: reqMap.get(bg) ?? 0,
  }));
}

export async function getDistrictAnalytics(filters: ReportFilterInput) {
  await connectDB();
  const reqMatch = buildRequestFilter(filters);
  const donationMatch = buildDonationFilter(filters);

  const [requestByDistrict, verifiedByDistrict] = await Promise.all([
    BloodDonationRequestModel.aggregate<{ _id: string; count: number }>([
      { $match: reqMatch },
      { $group: { _id: "$district", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 12 },
    ]),
    DonationRecordModel.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          ...donationMatch,
          verificationStatus: VERIFICATION_STATUSES.VERIFIED,
        },
      },
      { $group: { _id: "$district", count: { $sum: 1 } } },
    ]),
  ]);

  const donationMap = new Map(verifiedByDistrict.map((d) => [d._id, d.count]));

  return requestByDistrict.map((item) => ({
    district: item._id || "Unspecified",
    requests: item.count,
    verifiedDonations: donationMap.get(item._id) ?? 0,
  }));
}

export async function getRequestStatusBreakdown(filters: ReportFilterInput) {
  await connectDB();
  const reqMatch = buildRequestFilter(filters);
  const grouped = await BloodDonationRequestModel.aggregate<{
    _id: string;
    count: number;
  }>([
    { $match: reqMatch },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);

  const map = new Map(grouped.map((g) => [g._id, g.count]));
  const total = Array.from(map.values()).reduce((sum, n) => sum + n, 0);

  return [
    { status: "pending", label: "Pending", count: map.get("pending") ?? 0 },
    { status: "inprogress", label: "Accepted / In Progress", count: map.get("inprogress") ?? 0 },
    { status: "done", label: "Fulfilled", count: map.get("done") ?? 0 },
    { status: "canceled", label: "Canceled", count: map.get("canceled") ?? 0 },
  ].map((item) => ({
    ...item,
    percentage: total > 0 ? Math.round((item.count / total) * 100) : 0,
  }));
}

export async function getMonthlyTrends(filters: ReportFilterInput) {
  await connectDB();
  const now = new Date();
  const sixMonthsAgo = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)
  );

  const dateStart = filters.startDate ? new Date(filters.startDate) : sixMonthsAgo;
  const dateEnd = filters.endDate ? new Date(filters.endDate) : now;
  dateEnd.setUTCHours(23, 59, 59, 999);

  const donorMatch: Record<string, unknown> = {
    createdAt: { $gte: dateStart, $lte: dateEnd },
  };
  if (filters.bloodGroup) donorMatch.bloodGroup = filters.bloodGroup;
  if (filters.district) {
    const profiles = await ApplicationProfileModel.find({
      district: new RegExp(escapeRegex(filters.district), "i"),
    })
      .select("userId")
      .lean();
    donorMatch.userId = { $in: profiles.map((p) => p.userId) };
  }

  const reqMatch: Record<string, unknown> = {
    createdAt: { $gte: dateStart, $lte: dateEnd },
  };
  if (filters.bloodGroup) reqMatch.bloodGroup = filters.bloodGroup;
  if (filters.status) reqMatch.status = filters.status;
  if (filters.district) {
    reqMatch.district = new RegExp(escapeRegex(filters.district), "i");
  }

  const donationMatch: Record<string, unknown> = {
    donationDate: { $gte: dateStart, $lte: dateEnd },
    verificationStatus: VERIFICATION_STATUSES.VERIFIED,
  };
  if (filters.district) {
    donationMatch.district = new RegExp(escapeRegex(filters.district), "i");
  }

  const [donorTrend, requestTrend, donationTrend] = await Promise.all([
    DonorProfileModel.aggregate<{ _id: string; count: number }>([
      { $match: donorMatch },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    BloodDonationRequestModel.aggregate<{ _id: string; count: number }>([
      { $match: reqMatch },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    DonationRecordModel.aggregate<{ _id: string; count: number }>([
      { $match: donationMatch },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$donationDate" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const donorMap = new Map(donorTrend.map((d) => [d._id, d.count]));
  const reqMap = new Map(requestTrend.map((r) => [r._id, r.count]));
  const donMap = new Map(donationTrend.map((d) => [d._id, d.count]));

  const months: Array<{
    month: string;
    label: string;
    donors: number;
    requests: number;
    verifiedDonations: number;
  }> = [];

  const cursor = new Date(
    Date.UTC(dateStart.getUTCFullYear(), dateStart.getUTCMonth(), 1)
  );
  const endMonth = new Date(
    Date.UTC(dateEnd.getUTCFullYear(), dateEnd.getUTCMonth(), 1)
  );

  while (cursor <= endMonth && months.length < 24) {
    const key = cursor.toISOString().slice(0, 7);
    const label = cursor.toLocaleDateString("en-US", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
    months.push({
      month: key,
      label,
      donors: donorMap.get(key) ?? 0,
      requests: reqMap.get(key) ?? 0,
      verifiedDonations: donMap.get(key) ?? 0,
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return months;
}

export async function generateReportPdf(
  category: ReportCategory,
  filters: ReportFilterInput
): Promise<{ buffer: Buffer; filename: string }> {
  const [overview, bloodGroups, districts, statusBreakdown, trends] =
    await Promise.all([
      getReportsOverview(filters),
      getBloodGroupAnalytics(filters),
      getDistrictAnalytics(filters),
      getRequestStatusBreakdown(filters),
      getMonthlyTrends(filters),
    ]);

  const generatedAt = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const filtersSummary = formatFiltersSummary(filters);

  const metrics: PdfMetricRow[] = [
    { label: "Total Registered Users", value: String(overview.totalUsers) },
    { label: "Registered Donors", value: String(overview.totalDonors) },
    { label: "Available Donors", value: String(overview.availableDonors) },
    { label: "Total Blood Requests", value: String(overview.totalRequests) },
    { label: "Pending Requests", value: String(overview.pendingRequests) },
    { label: "Accepted / In Progress", value: String(overview.acceptedRequests) },
    { label: "Fulfilled Requests", value: String(overview.fulfilledRequests) },
    { label: "Verified Donations", value: String(overview.verifiedDonations) },
  ];

  const tables: PdfTableSection[] = [];

  if (category === "overview" || category === "blood-groups" || category === "donors") {
    tables.push({
      title: "Blood Group Distribution",
      headers: ["Blood Group", "Donors", "Available", "Requests"],
      rows: bloodGroups.map((g) => [
        g.bloodGroup,
        String(g.donors),
        String(g.availableDonors),
        String(g.requests),
      ]),
    });
  }

  if (category === "overview" || category === "requests") {
    tables.push({
      title: "Blood Request Status Breakdown",
      headers: ["Status", "Count", "Share"],
      rows: statusBreakdown.map((s) => [
        s.label,
        String(s.count),
        `${s.percentage}%`,
      ]),
    });
  }

  if (category === "overview" || category === "donations" || category === "requests") {
    tables.push({
      title: "District Statistics (Top 12)",
      headers: ["District", "Blood Requests", "Verified Donations"],
      rows: districts.map((d) => [
        d.district,
        String(d.requests),
        String(d.verifiedDonations),
      ]),
    });
  }

  if (category === "overview" || category === "donations" || category === "donors") {
    tables.push({
      title: "Monthly Activity Trends",
      headers: ["Month", "New Donors", "Requests", "Verified Donations"],
      rows: trends.map((t) => [
        t.label,
        String(t.donors),
        String(t.requests),
        String(t.verifiedDonations),
      ]),
    });
  }

  const titles: Record<ReportCategory, string> = {
    overview: "Platform Overview Report",
    donors: "Donor Statistics Report",
    requests: "Blood Request Report",
    donations: "Donation Activity Report",
    "blood-groups": "Blood Group Distribution Report",
  };

  const buffer = buildReportPdfBuffer({
    title: titles[category],
    subtitle:
      "Authorized HemoLink database summary (accepted requests are not counted as verified donations).",
    generatedAt,
    filtersSummary,
    metrics,
    tables,
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  return {
    buffer,
    filename: `hemolink-${category}-report-${dateStamp}.pdf`,
  };
}
