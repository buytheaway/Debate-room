import { Message, Room, Agent } from '@prisma/client';
import PDFDocument from 'pdfkit';

export function exportRoomMarkdown(room: Room, agents: Agent[], messages: Message[]): string {
  const lines: string[] = [];
  lines.push(`# ${room.title}`);
  lines.push('');
  lines.push(`Topic: ${room.topic}`);
  lines.push(`Format: ${room.format}`);
  lines.push('');
  lines.push('## Agents');
  for (const agent of agents) {
    lines.push(`- ${agent.name} (${agent.provider} / ${agent.model})`);
  }
  lines.push('');
  lines.push('## Transcript');
  for (const message of messages) {
    lines.push(`### ${message.speaker}`);
    lines.push(message.content);
    lines.push('');
  }
  return lines.join('\n');
}

export function exportRoomJson(room: Room, agents: Agent[], messages: Message[]): string {
  return JSON.stringify(
    {
      room,
      agents,
      messages
    },
    null,
    2
  );
}

export async function exportRoomPdf(
  room: Room,
  agents: Agent[],
  messages: Message[]
): Promise<Buffer> {
  const doc = new PDFDocument({ margin: 50 });
  const chunks: Buffer[] = [];

  doc.on('data', (chunk) => chunks.push(chunk as Buffer));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.fontSize(22).text(room.title);
  doc.moveDown(0.5);
  doc.fontSize(12).fillColor('#333333').text(`Topic: ${room.topic}`);
  doc.text(`Format: ${room.format}`);
  doc.moveDown();

  doc.fontSize(14).fillColor('#111111').text('Agents');
  doc.moveDown(0.3);
  for (const agent of agents) {
    doc.fontSize(11).fillColor('#333333').text(`- ${agent.name} (${agent.provider} / ${agent.model})`);
  }

  doc.moveDown();
  doc.fontSize(14).fillColor('#111111').text('Transcript');
  doc.moveDown(0.3);

  for (const message of messages) {
    doc.fontSize(12).fillColor('#111111').text(message.speaker.toUpperCase());
    doc.moveDown(0.2);
    doc.fontSize(11).fillColor('#333333').text(message.content, { align: 'left' });
    doc.moveDown();
  }

  doc.end();
  return done;
}
