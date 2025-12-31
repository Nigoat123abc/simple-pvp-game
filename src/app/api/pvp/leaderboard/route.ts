import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET() {
  try {
    const players = await db.player.findMany({
      orderBy: [
        { wins: 'desc' },
        { losses: 'asc' }
      ]
    })

    return NextResponse.json(players)
  } catch (error) {
    console.error('Error fetching leaderboard:', error)
    return NextResponse.json({ error: 'Failed to fetch leaderboard' }, { status: 500 })
  }
}
