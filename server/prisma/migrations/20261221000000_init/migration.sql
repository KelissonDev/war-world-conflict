-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RoomMode" AS ENUM ('MULTIPLAYER', 'SINGLE');

-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('LOBBY', 'PLAYING', 'FINISHED');

-- CreateEnum
CREATE TYPE "MemberKind" AS ENUM ('HUMAN', 'BOT');

-- CreateTable
CREATE TABLE "Room" (
    "id" UUID NOT NULL,
    "code" TEXT,
    "creationKey" TEXT NOT NULL,
    "mode" "RoomMode" NOT NULL,
    "status" "RoomStatus" NOT NULL,
    "hostPlayerId" UUID NOT NULL,
    "speed" TEXT NOT NULL,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "kickedSessions" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomMember" (
    "playerId" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "kind" "MemberKind" NOT NULL,
    "sessionId" TEXT,
    "seat" INTEGER NOT NULL,
    "nickname" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "ready" BOOLEAN NOT NULL DEFAULT false,
    "difficulty" TEXT,
    "personality" TEXT,

    CONSTRAINT "RoomMember_pkey" PRIMARY KEY ("playerId")
);

-- CreateTable
CREATE TABLE "Game" (
    "roomId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "state" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("roomId")
);

-- CreateTable
CREATE TABLE "GameAction" (
    "roomId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "playerId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "action" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameAction_pkey" PRIMARY KEY ("roomId","version")
);

-- CreateIndex
CREATE UNIQUE INDEX "Room_code_key" ON "Room"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Room_creationKey_key" ON "Room"("creationKey");

-- CreateIndex
CREATE INDEX "Room_status_updatedAt_idx" ON "Room"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "RoomMember_sessionId_idx" ON "RoomMember"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "RoomMember_roomId_sessionId_key" ON "RoomMember"("roomId", "sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "RoomMember_roomId_color_key" ON "RoomMember"("roomId", "color");

-- CreateIndex
CREATE UNIQUE INDEX "GameAction_roomId_playerId_actionId_key" ON "GameAction"("roomId", "playerId", "actionId");

-- AddForeignKey
ALTER TABLE "RoomMember" ADD CONSTRAINT "RoomMember_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Game" ADD CONSTRAINT "Game_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameAction" ADD CONSTRAINT "GameAction_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Game"("roomId") ON DELETE CASCADE ON UPDATE CASCADE;

-- No Supabase, o esquema "public" fica acessível pela API REST com a chave pública.
-- RLS ativo e sem políticas bloqueia esse acesso; o servidor liga-se como dono das tabelas
-- e não é afetado. Sem isto, qualquer pessoa poderia ler os objetivos secretos.
ALTER TABLE "Room" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RoomMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Game" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GameAction" ENABLE ROW LEVEL SECURITY;
-- Tabela interna do Prisma; não existe no PostgreSQL embutido.
ALTER TABLE IF EXISTS "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
