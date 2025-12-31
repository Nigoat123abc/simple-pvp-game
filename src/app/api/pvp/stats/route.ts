import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    const name = searchParams.get('name')

    if (!id || !name) {
      return NextResponse.json({ error: 'Missing player id or name' }, { status: 400 })
    }

    let player = await db.player.findFirst({
      where: { name }
    })

    if (!player) {
      return NextResponse.json({
        id,
        name,
        wins: 0,
        losses: 0,
        totalMatches: 0,
        history: []
      })
    }

    const allMatches = await db.match.findMany({
      where: {
        OR: [
          { player1Id: player.id },
          { player2Id: player.id }
        ]
      },
      orderBy: { createdAt: 'desc' },
      take: 20
    })

    const history = allMatches.map(match => {
      const opponent = match.player1Id === player.id ? match.player2 : match.player1
      return {
        opponent: opponent.name,
        winner: match.winnerId === player.id ? id : 'opponent',
        timestamp: match.createdAt,
        duration: match.duration
      }
    })

    const stats = {
      id,
      name: player.name,
      wins: player.wins,
      losses: player.losses,
      totalMatches: player.wins + player.losses,
      history
    }

    return NextResponse.json(stats)
  } catch (error) {
    console.error('Error fetching player stats:', error)
    return NextResponse.json({ error: 'Failed to fetch player stats' }, { status: 500 })
  }
}
