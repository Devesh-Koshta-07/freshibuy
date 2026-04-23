import { NextResponse } from 'next/server'

import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { isModeratorOrAbove } from '@/lib/rbac'
import DemandRequest from '@/models/demandRequest.model'
import ProductListingRequest from '@/models/productListingRequest.model'

const dayLabelFormatter = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
})

export async function GET() {
  try {
    await connectDB()
    const session = await auth()

    if (!session?.user?.id || !isModeratorOrAbove(session.user.role)) {
      return NextResponse.json({ message: 'Moderator access required.' }, { status: 403 })
    }

    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)

    const startOfWeek = new Date(startOfToday)
    startOfWeek.setDate(startOfWeek.getDate() - 6)

    const [statusCountsRaw, pendingByCategoryRaw, approvalsThisWeekRaw, flaggedDemands, summary] =
      await Promise.all([
        ProductListingRequest.aggregate([
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
            },
          },
        ]),
        ProductListingRequest.aggregate([
          {
            $match: { status: { $in: ['pending', 'revision'] } },
          },
          {
            $group: {
              _id: '$category',
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: 6 },
        ]),
        ProductListingRequest.aggregate([
          {
            $match: {
              reviewedAt: { $gte: startOfWeek },
              status: { $in: ['approved', 'rejected', 'revision'] },
            },
          },
          {
            $project: {
              reviewedDay: {
                $dateToString: { format: '%Y-%m-%d', date: '$reviewedAt' },
              },
              status: 1,
            },
          },
          {
            $group: {
              _id: '$reviewedDay',
              approved: {
                $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] },
              },
              rejected: {
                $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] },
              },
              revision: {
                $sum: { $cond: [{ $eq: ['$status', 'revision'] }, 1, 0] },
              },
            },
          },
          { $sort: { _id: 1 } },
        ]),
        DemandRequest.find({
          $or: [
            { moderatorFlag: { $exists: true, $ne: '' } },
            { 'reports.0': { $exists: true } },
          ],
        })
          .sort({ updatedAt: -1, upvoteCount: -1 })
          .limit(8)
          .select(
            'productName category city area status upvoteCount preorderCount commentCount reports moderatorFlag createdAt',
          )
          .lean(),
        Promise.all([
          ProductListingRequest.countDocuments({ status: 'pending' }),
          ProductListingRequest.countDocuments({ status: 'revision' }),
          ProductListingRequest.countDocuments({
            reviewedAt: { $gte: startOfToday },
            status: 'approved',
          }),
          ProductListingRequest.countDocuments({
            reviewedAt: { $gte: startOfToday },
            status: 'rejected',
          }),
          DemandRequest.countDocuments({
            $or: [
              { moderatorFlag: { $exists: true, $ne: '' } },
              { 'reports.0': { $exists: true } },
            ],
          }),
        ]),
      ])

    const [pendingListings, revisionListings, approvedToday, rejectedToday, flaggedDemandCount] = summary

    const statusCounts = Object.fromEntries(
      statusCountsRaw.map((entry) => [String(entry._id), Number(entry.count ?? 0)]),
    )

    const approvalsThisWeek = approvalsThisWeekRaw.map((entry) => ({
      date: String(entry._id),
      label: dayLabelFormatter.format(new Date(`${String(entry._id)}T00:00:00`)),
      approved: Number(entry.approved ?? 0),
      rejected: Number(entry.rejected ?? 0),
      revision: Number(entry.revision ?? 0),
    }))

    return NextResponse.json({
      summary: {
        pendingListings,
        revisionListings,
        approvedToday,
        rejectedToday,
        flaggedDemandCount,
      },
      statusCounts,
      pendingByCategory: pendingByCategoryRaw.map((entry) => ({
        category: String(entry._id),
        count: Number(entry.count ?? 0),
      })),
      approvalsThisWeek,
      flaggedDemands: flaggedDemands.map((item) => ({
        _id: String(item._id),
        productName: item.productName,
        category: item.category,
        city: item.city,
        area: item.area ?? '',
        status: item.status,
        upvoteCount: Number(item.upvoteCount ?? 0),
        preorderCount: Number(item.preorderCount ?? 0),
        commentCount: Number(item.commentCount ?? 0),
        reportCount: Array.isArray(item.reports) ? item.reports.length : 0,
        moderatorFlag: item.moderatorFlag ?? '',
        createdAt: item.createdAt,
      })),
    })
  } catch (error) {
    console.error('[moderator/dashboard] GET error:', error)
    return NextResponse.json(
      { message: `Error loading moderator dashboard: ${error}` },
      { status: 500 },
    )
  }
}
