import type { Chat, Message, Template } from "../types.js";

function hoursAgo(hours: number, now: Date): string {
  return new Date(now.getTime() - hours * 3600_000).toISOString();
}

export function buildDemoDataset(now = new Date()): {
  chats: Chat[];
  messages: Message[];
  templates: Template[];
} {
  const chats: Chat[] = [
    emptyChat("demo:maria-silva", "Maria Silva", "5511999001001"),
    emptyChat("demo:acme-parts", "Acme Parts", "5511988002002"),
    emptyChat("demo:mae", "Mãe", "5511977003003"),
    emptyChat("demo:joao-urgente", "João Pedido Urgente", "5511966004004"),
    emptyChat("demo:alex-chen", "Alex Chen", "14155550100"),
    emptyChat("demo:lucia-familia", "Lucia (família)", "5511955005005"),
  ];

  const messages: Message[] = [
    msg("demo:maria-silva", "m1", "Maria Silva", "Oi! Vocês fazem instalação ainda esta semana?", hoursAgo(30, now), "inbound"),
    msg("demo:maria-silva", "m2", "You", "Oi Maria, sim. Qual o melhor horário?", hoursAgo(29, now), "outbound"),
    msg(
      "demo:maria-silva",
      "m3",
      "Maria Silva",
      "Preciso de um orçamento urgente para 12 câmeras. Consegue mandar hoje?",
      hoursAgo(5, now),
      "inbound",
    ),
    msg("demo:acme-parts", "a1", "You", "Bom dia, o lote 4481 já saiu?", hoursAgo(20, now), "outbound"),
    msg(
      "demo:acme-parts",
      "a2",
      "Acme Parts",
      "Saiu ontem. O pagamento da fatura 9921 ainda está pendente, pode confirmar?",
      hoursAgo(8, now),
      "inbound",
    ),
    msg("demo:mae", "f1", "Mãe", "Filho, você chegou bem? Me avisa quando puder.", hoursAgo(3, now), "inbound"),
    msg(
      "demo:joao-urgente",
      "j1",
      "João Pedido Urgente",
      "ASAP: the client deadline is today. Can you send the quote now?",
      hoursAgo(1.5, now),
      "inbound",
    ),
    msg(
      "demo:joao-urgente",
      "j2",
      "João Pedido Urgente",
      "Também preciso saber se o problema da entrega de ontem foi resolvido.",
      hoursAgo(1.2, now),
      "inbound",
    ),
    msg("demo:alex-chen", "c1", "Alex Chen", "Hi, do you ship to Austin?", hoursAgo(50, now), "inbound"),
    msg("demo:alex-chen", "c2", "You", "Yes, 3-5 business days.", hoursAgo(49, now), "outbound"),
    msg("demo:alex-chen", "c3", "Alex Chen", "Great, thanks!", hoursAgo(48, now), "inbound"),
    msg("demo:alex-chen", "c4", "You", "You're welcome — shout if you need anything else.", hoursAgo(47, now), "outbound"),
    msg(
      "demo:lucia-familia",
      "l1",
      "Lucia (família)",
      "Vamos almoçar domingo? O João cancela se chover.",
      hoursAgo(12, now),
      "inbound",
    ),
    msg(
      "demo:lucia-familia",
      "l2",
      "Lucia (família)",
      "Me responde quando der, sem pressa.",
      hoursAgo(11, now),
      "inbound",
    ),
  ];

  const templates: Template[] = [
    {
      name: "quote_followup",
      language: "pt_BR",
      status: "APPROVED",
      category: "UTILITY",
      body: "Olá {{1}}, segue o orçamento solicitado. Qualquer dúvida, responda esta mensagem.",
    },
    {
      name: "order_update",
      language: "en_US",
      status: "APPROVED",
      category: "UTILITY",
      body: "Hi {{1}}, your order {{2}} is now {{3}}.",
    },
    {
      name: "hello_world",
      language: "en_US",
      status: "APPROVED",
      category: "MARKETING",
      body: "Hello World",
    },
  ];

  return { chats, messages, templates };
}

function emptyChat(chatId: string, name: string, phone: string): Chat {
  return {
    chat_id: chatId,
    name,
    source: "demo",
    phone,
    message_count: 0,
    unread_count: 0,
  };
}

function msg(
  chatId: string,
  suffix: string,
  sender: string,
  body: string,
  timestamp: string,
  direction: Message["direction"],
): Message {
  return {
    message_id: `${chatId}:${suffix}`,
    chat_id: chatId,
    sender,
    body,
    timestamp,
    direction,
    source: "demo",
  };
}
