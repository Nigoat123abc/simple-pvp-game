import { createServer } from 'http'
import { Server } from 'http'
import { Server as SocketIOServer } from 'socket.io'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const httpServer = createServer()
const io = new SocketIOServer(httpServer, {
  path: '/',
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  },
  pingTimeout: 60000,
  pingInterval: 25000,
})

interface Player {
  id: string
  name: string
  health: number
  maxHealth: number
  attack: number
  defense: number
  wins: number
  losses: number
}

interface GameAction {
  gameId: string
  playerId: string
  type: 'attack' | 'defend' | 'heal' | 'special'
  damage: number
}

interface GameState {
  id: string
  status: 'waiting' | 'playing' | 'ended'
  player1: Player
  player2: Player
  currentTurn: string
  timeLeft: number
  winner?: string
  actions: any[]
  defendingPlayer?: string
}

interface QueuePlayer {
  socketId: string
  name: string
}

const queue: QueuePlayer[] = []
const games = new Map<string, GameState>()
const activePlayers = new Map<string, { socket: any; gameId?: string }>()

const generateGameId = () => `game_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

const createPlayer = (id: string, name: string): Player => ({
  id,
  name,
  health: 100,
  maxHealth: 100,
  attack: Math.floor(Math.random() * 10) + 10,
  defense: Math.floor(Math.random() * 10) + 5,
  wins: 0,
  losses: 0
})

const createGameState = (player1: QueuePlayer, player2: QueuePlayer): GameState => ({
  id: generateGameId(),
  status: 'playing',
  player1: createPlayer(player1.socketId, player1.name),
  player2: createPlayer(player2.socketId, player2.name),
  currentTurn: player1.socketId,
  timeLeft: 30,
  actions: [],
  defendingPlayer: undefined
})

const saveMatchToDatabase = async (gameState: GameState, duration: number) => {
  try {
    let player1 = await prisma.player.findFirst({
      where: { name: gameState.player1.name }
    })

    let player2 = await prisma.player.findFirst({
      where: { name: gameState.player2.name }
    })

    if (!player1) {
      player1 = await prisma.player.create({
        data: { name: gameState.player1.name }
      })
    }

    if (!player2) {
      player2 = await prisma.player.create({
        data: { name: gameState.player2.name }
      })
    }

    const winnerId = gameState.winner === gameState.player1.id ? player1.id : player2.id

    await prisma.match.create({
      data: {
        player1Id: player1.id,
        player2Id: player2.id,
        winnerId,
        player1Health: gameState.player1.health,
        player2Health: gameState.player2.health,
        duration
      }
    })

    if (gameState.winner === gameState.player1.id) {
      await prisma.player.update({
        where: { id: player1.id },
        data: { wins: { increment: 1 } }
      })
      await prisma.player.update({
        where: { id: player2.id },
        data: { losses: { increment: 1 } }
      })
    } else {
      await prisma.player.update({
        where: { id: player2.id },
        data: { wins: { increment: 1 } }
      })
      await prisma.player.update({
        where: { id: player1.id },
        data: { losses: { increment: 1 } }
      })
    }
  } catch (error) {
    console.error('Error saving match:', error)
  }
}

const processGameAction = (gameState: GameState, action: GameAction, socket: any) => {
  const { playerId, type, damage } = action
  const isPlayer1 = playerId === gameState.player1.id
  const attacker = isPlayer1 ? gameState.player1 : gameState.player2
  const defender = isPlayer1 ? gameState.player2 : gameState.player1

  let actionMessage = ''
  let actualDamage = 0

  switch (type) {
    case 'attack':
      actualDamage = Math.max(1, damage - defender.defense)
      defender.health = Math.max(0, defender.health - actualDamage)
      actionMessage = `${attacker.name} attacked ${defender.name} for ${actualDamage} damage!`
      break

    case 'defend':
      gameState.defendingPlayer = playerId
      actionMessage = `${attacker.name} is defending!`
      break

    case 'heal':
      const healAmount = Math.floor(Math.random() * 15) + 10
      attacker.health = Math.min(attacker.maxHealth, attacker.health + healAmount)
      actionMessage = `${attacker.name} healed for ${healAmount} HP!`
      break

    case 'special':
      actualDamage = damage + (Math.floor(Math.random() * 20) + 10)
      if (gameState.defendingPlayer === defender.id) {
        actualDamage = Math.floor(actualDamage * 0.5)
      }
      defender.health = Math.max(0, defender.health - actualDamage)
      actionMessage = `${attacker.name} used Special Attack on ${defender.name} for ${actualDamage} damage!`
      break
  }

  gameState.actions.push({
    playerId,
    type,
    damage: actualDamage,
    timestamp: Date.now()
  })

  gameState.defendingPlayer = undefined

  if (defender.health <= 0) {
    gameState.status = 'ended'
    gameState.winner = attacker.id
    gameState.timeLeft = 0
    actionMessage = `${attacker.name} is victorious!`
  } else {
    gameState.currentTurn = defender.id
    gameState.timeLeft = 30
  }

  io.to(gameState.id).emit('action-log', actionMessage)
  io.to(gameState.id).emit('game-update', gameState)

  if (gameState.status === 'ended') {
    io.to(gameState.id).emit('game-ended', {
      winner: gameState.winner,
      gameState
    })
    const duration = 30 - gameState.timeLeft
    saveMatchToDatabase(gameState, duration)
    games.delete(gameState.id)
  }
}

const startGameTimer = (gameId: string) => {
  const gameState = games.get(gameId)
  if (!gameState) return

  const timer = setInterval(() => {
    const currentGameState = games.get(gameId)
    if (!currentGameState || currentGameState.status !== 'playing') {
      clearInterval(timer)
      return
    }

    currentGameState.timeLeft--

    if (currentGameState.timeLeft <= 0) {
      currentGameState.currentTurn = currentGameState.currentTurn === currentGameState.player1.id 
        ? currentGameState.player2.id 
        : currentGameState.player1.id
      currentGameState.timeLeft = 30
      io.to(gameId).emit('game-update', currentGameState)
    } else {
      io.to(gameId).emit('game-update', currentGameState)
    }

    if (currentGameState.player1.health <= 0 || currentGameState.player2.health <= 0) {
      clearInterval(timer)
    }
  }, 1000)
}

io.on('connection', (socket) => {
  console.log(`Player connected: ${socket.id}`)

  socket.on('join-queue', (data: { name: string }) => {
    const { name } = data
    const queuePlayer: QueuePlayer = { socketId: socket.id, name }
    
    activePlayers.set(socket.id, { socket })
    queue.push(queuePlayer)

    queue.forEach((player, index) => {
      const playerSocket = activePlayers.get(player.socketId)?.socket
      if (playerSocket) {
        playerSocket.emit('queue-update', { position: index + 1 })
      }
    })

    if (queue.length >= 2) {
      const player1 = queue.shift()!
      const player2 = queue.shift()!
      
      const gameState = createGameState(player1, player2)
      games.set(gameState.id, gameState)

      const socket1 = activePlayers.get(player1.socketId)?.socket
      const socket2 = activePlayers.get(player2.socketId)?.socket

      if (socket1 && socket2) {
        socket1.join(gameState.id)
        socket2.join(gameState.id)

        activePlayers.set(player1.socketId, { socket: socket1, gameId: gameState.id })
        activePlayers.set(player2.socketId, { socket: socket2, gameId: gameState.id })

        socket1.emit('match-found', gameState)
        socket2.emit('match-found', gameState)

        startGameTimer(gameState.id)
      }
    }

    console.log(`${name} joined queue. Queue size: ${queue.length}`)
  })

  socket.on('leave-queue', () => {
    const index = queue.findIndex(p => p.socketId === socket.id)
    if (index !== -1) {
      queue.splice(index, 1)
      
      queue.forEach((player, idx) => {
        const playerSocket = activePlayers.get(player.socketId)?.socket
        if (playerSocket) {
          playerSocket.emit('queue-update', { position: idx + 1 })
        }
      })
    }
    activePlayers.delete(socket.id)
    console.log(`Player left queue: ${socket.id}`)
  })

  socket.on('game-action', (action: GameAction) => {
    const playerData = activePlayers.get(socket.id)
    if (!playerData?.gameId) return

    const gameState = games.get(playerData.gameId)
    if (!gameState || gameState.status !== 'playing') return

    if (gameState.currentTurn !== socket.id) return

    processGameAction(gameState, action, socket)
  })

  socket.on('disconnect', () => {
    const playerData = activePlayers.get(socket.id)
    
    if (playerData?.gameId) {
      const gameState = games.get(playerData.gameId)
      if (gameState && gameState.status === 'playing') {
        gameState.status = 'ended'
        gameState.winner = socket.id === gameState.player1.id ? gameState.player2.id : gameState.player1.id
        io.to(playerData.gameId).emit('game-ended', {
          winner: gameState.winner,
          gameState
        })
        games.delete(playerData.gameId)
      }
    }

    const index = queue.findIndex(p => p.socketId === socket.id)
    if (index !== -1) {
      queue.splice(index, 1)
    }

    activePlayers.delete(socket.id)
    console.log(`Player disconnected: ${socket.id}`)
  })

  socket.on('error', (error) => {
    console.error(`Socket error (${socket.id}):`, error)
  })
})

const PORT = 3003
httpServer.listen(PORT, () => {
  console.log(`PVP WebSocket server running on port ${PORT}`)
})

process.on('SIGTERM', () => {
  console.log('Received SIGTERM signal, shutting down server...')
  httpServer.close(() => {
    prisma.$disconnect()
    console.log('PVP server closed')
    process.exit(0)
  })
})

process.on('SIGINT', () => {
  console.log('Received SIGINT signal, shutting down server...')
  httpServer.close(() => {
    prisma.$disconnect()
    console.log('PVP server closed')
    process.exit(0)
  })
})
