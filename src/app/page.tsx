'use client'

import { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { Swords, Trophy, User, Clock, Skull, TrendingUp, Shield, Zap, Heart, Cpu } from 'lucide-react'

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

interface GameState {
  id: string
  status: 'waiting' | 'playing' | 'ended'
  player1: Player
  player2: Player
  currentTurn: string
  timeLeft: number
  winner?: string
  actions: Action[]
  defendingPlayer?: string
}

interface Action {
  playerId: string
  type: 'attack' | 'defend' | 'heal' | 'special'
  damage: number
  timestamp: number
}

const aiNames = ['ShadowBot', 'CyberNinja', 'IronFist', 'AlphaStrike', 'ThunderBolt', 'NeonBlade', 'StormRider', 'PixelPunk']

export default function PvPGame() {
  const [playerName, setPlayerName] = useState('')
  const [playerId, setPlayerId] = useState('')
  const [gameState, setGameState] = useState<GameState | null>(null)
  const [activeTab, setActiveTab] = useState('lobby')
  const [isMyTurn, setIsMyTurn] = useState(false)
  const [gameLogs, setGameLogs] = useState<string[]>([])
  const [specialCooldown, setSpecialCooldown] = useState(0)
  const [aiSpecialCooldown, setAiSpecialCooldown] = useState(0)
  const [isAiTurn, setIsAiTurn] = useState(false)

  useEffect(() => {
    const savedId = localStorage.getItem('pvpPlayerId')
    if (savedId) {
      setPlayerId(savedId)
      const savedName = localStorage.getItem('pvpPlayerName')
      if (savedName) {
        setPlayerName(savedName)
      }
    }
  }, [])

  useEffect(() => {
    let cooldownInterval: NodeJS.Timeout
    if (specialCooldown > 0) {
      cooldownInterval = setInterval(() => {
        setSpecialCooldown(prev => Math.max(0, prev - 1))
      }, 1000)
    }
    return () => clearInterval(cooldownInterval)
  }, [specialCooldown])

  useEffect(() => {
    let aiCooldownInterval: NodeJS.Timeout
    if (aiSpecialCooldown > 0) {
      aiCooldownInterval = setInterval(() => {
        setAiSpecialCooldown(prev => Math.max(0, prev - 1))
      }, 1000)
    }
    return () => clearInterval(aiCooldownInterval)
  }, [aiSpecialCooldown])

  useEffect(() => {
    let gameTimer: NodeJS.Timeout
    if (gameState && gameState.status === 'playing' && gameState.timeLeft > 0) {
      gameTimer = setInterval(() => {
        setGameState(prev => {
          if (!prev || prev.status !== 'playing') return prev
          const newTimeLeft = prev.timeLeft - 1
          if (newTimeLeft <= 0) {
            const nextTurn = prev.currentTurn === prev.player1.id ? prev.player2.id : prev.player1.id
            return { ...prev, currentTurn: nextTurn, timeLeft: 30 }
          }
          return { ...prev, timeLeft: newTimeLeft }
        })
      }, 1000)
    }
    return () => clearInterval(gameTimer)
  }, [gameState])

  useEffect(() => {
    if (gameState && gameState.status === 'playing' && gameState.currentTurn === gameState.player2.id && !isAiTurn) {
      setIsAiTurn(true)
      const aiThinkTime = Math.random() * 1500 + 1000
      setTimeout(() => {
        if (gameState && gameState.currentTurn === gameState.player2.id) {
          performAiAction()
        }
        setIsAiTurn(false)
      }, aiThinkTime)
    }
  }, [gameState, isAiTurn])

  const createPlayer = (id: string, name: string, isAi = false): Player => ({
    id,
    name,
    health: 100,
    maxHealth: 100,
    attack: isAi ? Math.floor(Math.random() * 5) + 12 : Math.floor(Math.random() * 10) + 10,
    defense: isAi ? Math.floor(Math.random() * 5) + 8 : Math.floor(Math.random() * 10) + 5,
    wins: 0,
    losses: 0
  })

  const startGame = () => {
    if (!playerName.trim()) return
    
    const id = playerId || Date.now().toString()
    setPlayerId(id)
    localStorage.setItem('pvpPlayerId', id)
    localStorage.setItem('pvpPlayerName', playerName)

    const player = createPlayer(id, playerName)
    const aiName = aiNames[Math.floor(Math.random() * aiNames.length)]
    const aiPlayer = createPlayer('ai-player', aiName, true)

    const newGameState: GameState = {
      id: `game_${Date.now()}`,
      status: 'playing',
      player1: player,
      player2: aiPlayer,
      currentTurn: player.id,
      timeLeft: 30,
      actions: []
    }

    setGameState(newGameState)
    setIsMyTurn(true)
    setGameLogs([`Battle started! ${playerName} vs ${aiName}`])
    setSpecialCooldown(0)
    setAiSpecialCooldown(0)
  }

  const calculateDamage = (attacker: Player, defender: Player, actionType: 'attack' | 'special', isDefending: boolean): number => {
    const baseDamage = actionType === 'attack' 
      ? Math.floor(Math.random() * 20) + 10
      : Math.floor(Math.random() * 30) + 20
    let damage = Math.max(1, baseDamage - defender.defense)
    if (isDefending) {
      damage = Math.floor(damage * 0.5)
    }
    return damage
  }

  const processAction = (type: 'attack' | 'defend' | 'heal' | 'special', isAi = false) => {
    if (!gameState || gameState.status !== 'playing') return

    const isPlayer1 = !isAi
    const attacker = isPlayer1 ? gameState.player1 : gameState.player2
    const defender = isPlayer1 ? gameState.player2 : gameState.player1
    const isDefending = gameState.defendingPlayer === defender.id

    let actionMessage = ''
    let actualDamage = 0

    switch (type) {
      case 'attack':
        actualDamage = calculateDamage(attacker, defender, 'attack', isDefending)
        defender.health = Math.max(0, defender.health - actualDamage)
        actionMessage = `${attacker.name} attacked ${defender.name} for ${actualDamage} damage!`
        break

      case 'defend':
        gameState.defendingPlayer = attacker.id
        actionMessage = `${attacker.name} is defending!`
        break

      case 'heal':
        const healAmount = Math.floor(Math.random() * 15) + 10
        attacker.health = Math.min(attacker.maxHealth, attacker.health + healAmount)
        actionMessage = `${attacker.name} healed for ${healAmount} HP!`
        break

      case 'special':
        actualDamage = calculateDamage(attacker, defender, 'special', isDefending)
        defender.health = Math.max(0, defender.health - actualDamage)
        actionMessage = `${attacker.name} used Special Attack on ${defender.name} for ${actualDamage} damage!`
        if (isAi) {
          setAiSpecialCooldown(5)
        } else {
          setSpecialCooldown(5)
        }
        break
    }

    gameState.actions.push({
      playerId: attacker.id,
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

    setGameState({ ...gameState })
    setIsMyTurn(gameState.currentTurn === gameState.player1.id)
    setGameLogs(prev => [...prev, actionMessage])
  }

  const performAction = (type: 'attack' | 'defend' | 'heal' | 'special') => {
    if (!gameState || gameState.status !== 'playing' || !isMyTurn) return
    if (type === 'special' && specialCooldown > 0) return
    processAction(type)
  }

  const performAiAction = () => {
    if (!gameState || gameState.status !== 'playing') return

    const health = gameState.player2.health
    const maxHealth = gameState.player2.maxHealth
    const healthPercent = health / maxHealth

    let action: 'attack' | 'defend' | 'heal' | 'special'
    const random = Math.random()

    if (healthPercent < 0.3 && random < 0.6) {
      action = 'heal'
    } else if (aiSpecialCooldown === 0 && random < 0.4) {
      action = 'special'
    } else if (healthPercent < 0.5 && random < 0.5) {
      action = 'defend'
    } else if (random < 0.7) {
      action = 'attack'
    } else if (random < 0.85) {
      action = 'defend'
    } else {
      action = 'heal'
    }

    processAction(action, true)
  }

  const resetGame = () => {
    setGameState(null)
    setGameLogs([])
    setSpecialCooldown(0)
    setAiSpecialCooldown(0)
    setIsMyTurn(false)
    setIsAiTurn(false)
  }

  const getHealthColor = (health: number, maxHealth: number) => {
    const percentage = (health / maxHealth) * 100
    if (percentage > 60) return 'bg-green-500'
    if (percentage > 30) return 'bg-yellow-500'
    return 'bg-red-500'
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-black flex flex-col">
      <header className="border-b border-gray-700 bg-black/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Swords className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-white">PVP ARENA <span className="text-sm font-normal text-gray-400">vs AI</span></h1>
          </div>
          {playerId && (
            <div className="flex items-center gap-4">
              <Avatar className="h-10 w-10 border-2 border-red-500">
                <AvatarFallback className="bg-red-500/20 text-red-500">
                  {playerName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="text-white font-semibold">{playerName}</span>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-6">
        {!gameState ? (
          <div className="max-w-md mx-auto mt-20">
            <Card className="bg-gray-800/50 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white text-2xl flex items-center gap-2">
                  <Swords className="h-6 w-6 text-red-500" />
                  Battle vs AI
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Test your skills against an AI opponent
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Input
                  placeholder="Enter your warrior name..."
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="bg-gray-700 border-gray-600 text-white"
                  maxLength={20}
                />
                <Button 
                  onClick={startGame}
                  disabled={!playerName.trim()}
                  className="w-full bg-red-600 hover:bg-red-700"
                >
                  <Cpu className="h-5 w-5 mr-2" />
                  Start Battle
                </Button>
              </CardContent>
            </Card>

            <Card className="bg-gray-800/50 border-gray-700 mt-6">
              <CardHeader>
                <CardTitle className="text-white">How to Play</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-gray-700/50 rounded-lg">
                    <Swords className="h-6 w-6 text-red-500 mb-2" />
                    <h3 className="text-white font-semibold mb-1">Attack</h3>
                    <p className="text-sm text-gray-400">Deal damage to your opponent</p>
                  </div>
                  <div className="p-4 bg-gray-700/50 rounded-lg">
                    <Shield className="h-6 w-6 text-blue-500 mb-2" />
                    <h3 className="text-white font-semibold mb-1">Defend</h3>
                    <p className="text-sm text-gray-400">Reduce incoming damage for 1 turn</p>
                  </div>
                  <div className="p-4 bg-gray-700/50 rounded-lg">
                    <Heart className="h-6 w-6 text-green-500 mb-2" />
                    <h3 className="text-white font-semibold mb-1">Heal</h3>
                    <p className="text-sm text-gray-400">Restore a portion of your health</p>
                  </div>
                  <div className="p-4 bg-gray-700/50 rounded-lg">
                    <Zap className="h-6 w-6 text-purple-500 mb-2" />
                    <h3 className="text-white font-semibold mb-1">Special</h3>
                    <p className="text-sm text-gray-400">Powerful attack with 5 turn cooldown</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="bg-gray-800/50 border-gray-700 lg:col-span-2">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-white text-xl">Battle Arena</CardTitle>
                    <Badge variant={gameState.status === 'playing' ? 'default' : 'secondary'}>
                      {gameState.status.toUpperCase()}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-2 gap-8">
                    <div className={`p-4 rounded-lg border-2 ${gameState.currentTurn === gameState.player1.id ? 'border-red-500 bg-red-500/10' : 'border-gray-600 bg-gray-700/50'}`}>
                      <div className="flex items-center gap-3 mb-4">
                        <Avatar className="h-12 w-12 border-2 border-red-500">
                          <AvatarFallback className="bg-red-500/20 text-red-500 text-lg">
                            {gameState.player1.name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="text-white font-bold">{gameState.player1.name}</div>
                          <Badge className="bg-blue-500">Player 1</Badge>
                        </div>
                      </div>
                      <div className="space-y-3">
                        <div>
                          <div className="flex justify-between text-sm text-gray-400 mb-1">
                            <span>Health</span>
                            <span>{gameState.player1.health}/{gameState.player1.maxHealth}</span>
                          </div>
                          <Progress value={(gameState.player1.health / gameState.player1.maxHealth) * 100} className="h-3">
                            <div className={`h-full ${getHealthColor(gameState.player1.health, gameState.player1.maxHealth)} transition-all`} />
                          </Progress>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2 bg-gray-700/50 rounded">
                            <Zap className="h-4 w-4 text-yellow-500 mx-auto mb-1" />
                            <div className="text-white text-sm font-bold">{gameState.player1.attack}</div>
                            <div className="text-gray-500 text-xs">ATK</div>
                          </div>
                          <div className="p-2 bg-gray-700/50 rounded">
                            <Shield className="h-4 w-4 text-blue-500 mx-auto mb-1" />
                            <div className="text-white text-sm font-bold">{gameState.player1.defense}</div>
                            <div className="text-gray-500 text-xs">DEF</div>
                          </div>
                          <div className="p-2 bg-gray-700/50 rounded">
                            <Heart className="h-4 w-4 text-red-500 mx-auto mb-1" />
                            <div className="text-white text-sm font-bold">{gameState.player1.wins}</div>
                            <div className="text-gray-500 text-xs">WINS</div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className={`p-4 rounded-lg border-2 ${gameState.currentTurn === gameState.player2.id ? 'border-red-500 bg-red-500/10' : 'border-gray-600 bg-gray-700/50'}`}>
                      <div className="flex items-center gap-3 mb-4">
                        <Avatar className="h-12 w-12 border-2 border-purple-500">
                          <AvatarFallback className="bg-purple-500/20 text-purple-500 text-lg">
                            {gameState.player2.name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="text-white font-bold flex items-center gap-2">
                            {gameState.player2.name}
                            <Cpu className="h-4 w-4 text-purple-400" />
                          </div>
                          <Badge className="bg-purple-500">AI</Badge>
                        </div>
                      </div>
                      <div className="space-y-3">
                        <div>
                          <div className="flex justify-between text-sm text-gray-400 mb-1">
                            <span>Health</span>
                            <span>{gameState.player2.health}/{gameState.player2.maxHealth}</span>
                          </div>
                          <Progress value={(gameState.player2.health / gameState.player2.maxHealth) * 100} className="h-3">
                            <div className={`h-full ${getHealthColor(gameState.player2.health, gameState.player2.maxHealth)} transition-all`} />
                          </Progress>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="p-2 bg-gray-700/50 rounded">
                            <Zap className="h-4 w-4 text-yellow-500 mx-auto mb-1" />
                            <div className="text-white text-sm font-bold">{gameState.player2.attack}</div>
                            <div className="text-gray-500 text-xs">ATK</div>
                          </div>
                          <div className="p-2 bg-gray-700/50 rounded">
                            <Shield className="h-4 w-4 text-blue-500 mx-auto mb-1" />
                            <div className="text-white text-sm font-bold">{gameState.player2.defense}</div>
                            <div className="text-gray-500 text-xs">DEF</div>
                          </div>
                          <div className="p-2 bg-gray-700/50 rounded">
                            <Heart className="h-4 w-4 text-red-500 mx-auto mb-1" />
                            <div className="text-white text-sm font-bold">{gameState.player2.wins}</div>
                            <div className="text-gray-500 text-xs">WINS</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-4 py-4">
                    <Clock className="h-6 w-6 text-gray-400" />
                    <span className="text-white text-2xl font-bold">{gameState.timeLeft}s</span>
                  </div>

                  {gameState.status === 'playing' && (
                    <div className="space-y-3">
                      <div className={`text-center p-3 rounded-lg ${isMyTurn ? 'bg-green-500/20 border border-green-500' : 'bg-gray-700/50'}`}>
                        <p className="text-white font-semibold">
                          {isMyTurn ? 'Your Turn!' : isAiTurn ? 'AI is thinking...' : 'AI\'s Turn...'}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <Button 
                          onClick={() => performAction('attack')}
                          disabled={!isMyTurn}
                          className="bg-red-600 hover:bg-red-700 h-auto py-4 flex flex-col gap-2"
                        >
                          <Swords className="h-6 w-6" />
                          <span className="font-bold">Attack</span>
                        </Button>
                        <Button 
                          onClick={() => performAction('defend')}
                          disabled={!isMyTurn}
                          className="bg-blue-600 hover:bg-blue-700 h-auto py-4 flex flex-col gap-2"
                        >
                          <Shield className="h-6 w-6" />
                          <span className="font-bold">Defend</span>
                        </Button>
                        <Button 
                          onClick={() => performAction('heal')}
                          disabled={!isMyTurn}
                          className="bg-green-600 hover:bg-green-700 h-auto py-4 flex flex-col gap-2"
                        >
                          <Heart className="h-6 w-6" />
                          <span className="font-bold">Heal</span>
                        </Button>
                        <Button 
                          onClick={() => performAction('special')}
                          disabled={!isMyTurn || specialCooldown > 0}
                          className={`h-auto py-4 flex flex-col gap-2 ${specialCooldown > 0 ? 'bg-gray-600 cursor-not-allowed' : 'bg-purple-600 hover:bg-purple-700'}`}
                        >
                          <Zap className="h-6 w-6" />
                          <span className="font-bold">Special</span>
                          {specialCooldown > 0 && <span className="text-xs">{specialCooldown}s</span>}
                        </Button>
                      </div>
                    </div>
                  )}

                  {gameState.status === 'ended' && (
                    <div className="text-center py-8">
                      {gameState.winner === gameState.player1.id ? (
                        <div className="space-y-4">
                          <Trophy className="h-16 w-16 text-yellow-500 mx-auto" />
                          <h2 className="text-3xl font-bold text-yellow-500">VICTORY!</h2>
                          <p className="text-gray-400">You defeated the AI opponent!</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <Skull className="h-16 w-16 text-red-500 mx-auto" />
                          <h2 className="text-3xl font-bold text-red-500">DEFEATED</h2>
                          <p className="text-gray-400">The AI was too powerful this time!</p>
                        </div>
                      )}
                      <div className="flex gap-4 justify-center mt-6">
                        <Button 
                          onClick={startGame}
                          className="bg-red-600 hover:bg-red-700"
                        >
                          Play Again
                        </Button>
                        <Button 
                          onClick={resetGame}
                          variant="outline"
                          className="border-gray-600 text-white hover:bg-gray-700"
                        >
                          Back to Lobby
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="bg-gray-800/50 border-gray-700">
                <CardHeader>
                  <CardTitle className="text-white">Battle Log</CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px] pr-4">
                    <div className="space-y-2">
                      {gameLogs.length === 0 ? (
                        <p className="text-gray-500 text-center py-8">Battle in progress...</p>
                      ) : (
                        gameLogs.map((log, index) => (
                          <div key={index} className="text-sm text-gray-300 p-2 bg-gray-700/30 rounded">
                            {log}
                          </div>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-gray-700 bg-black/50 backdrop-blur-sm py-4 mt-auto">
        <div className="container mx-auto px-4 text-center text-gray-500">
          <p>PVP Arena vs AI - Test your battle skills!</p>
        </div>
      </footer>
    </div>
  )
}
