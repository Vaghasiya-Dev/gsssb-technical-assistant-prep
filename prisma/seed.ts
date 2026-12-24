import { PrismaClient, SyllabusNodeType, SyllabusPart } from "@prisma/client";
import referenceData from "./reference-data.json";

const prisma = new PrismaClient();

type ReferenceNode = {
  id: string;
  title: string;
  type?: "PART" | "TOPIC" | "SUBTOPIC" | "DETAIL";
  code?: string;
  order: number;
  children: ReferenceNode[];
};

type ReferencePart = ReferenceNode & { code: "PART_A" | "PART_B" };
type ReferenceDay = {
  date: string;
  weekNumber: number;
  title: string;
  objective: string;
  plannedMinutes: number;
};

function flattenNodes(
  node: ReferenceNode,
  part: SyllabusPart,
  parentId: string | null = null,
): Array<{
  id: string;
  part: SyllabusPart;
  type: SyllabusNodeType;
  title: string;
  order: number;
  parentId: string | null;
}> {
  const type = node.type ?? "PART";
  return [
    {
      id: node.id,
      part,
      type,
      title: node.title,
      order: node.order,
      parentId,
    },
    ...node.children.flatMap((child) =>
      flattenNodes(child, part, node.id),
    ),
  ];
}

function normalize(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, "");
}

async function seedSyllabus() {
  const data = referenceData.syllabus.parts as ReferencePart[];
  const nodes = data.flatMap((part) =>
    flattenNodes(part, part.code as SyllabusPart),
  );

  await prisma.$transaction(
    async (transaction) => {
      await Promise.all(
        nodes.map((node) =>
          transaction.syllabusNode.upsert({
            where: { id: node.id },
            create: node,
            update: {
              part: node.part,
              type: node.type,
              title: node.title,
              order: node.order,
              parentId: node.parentId,
            },
          }),
        ),
      );
    },
    { timeout: 300_000 },
  );
}

async function seedRoadmap() {
  const days = referenceData.roadmap as ReferenceDay[];
  const startDate = new Date("2026-12-28T00:00:00.000Z");
  const endDate = new Date("2027-04-05T00:00:00.000Z");
  const syllabusNodes = await prisma.syllabusNode.findMany({
    where: { type: { in: ["TOPIC", "SUBTOPIC"] } },
    select: { id: true, title: true },
  });

  await prisma.roadmapDay.deleteMany({
    where: {
      OR: [
        { date: { lt: startDate } },
        { date: { gte: endDate } },
      ],
    },
  });

  const links: Array<{ dayDate: Date; nodeId: string }> = [];
  for (const day of days) {
    const dayDate = new Date(`${day.date}T00:00:00.000Z`);
    await prisma.roadmapDay.upsert({
      where: { date: dayDate },
      create: {
        date: dayDate,
        weekNumber: day.weekNumber,
        title: day.title,
        objective: day.objective,
        plannedMinutes: day.plannedMinutes,
      },
      update: {
        weekNumber: day.weekNumber,
        title: day.title,
        objective: day.objective,
        plannedMinutes: day.plannedMinutes,
      },
    });

    const objective = normalize(day.objective);
    for (const node of syllabusNodes) {
      const title = normalize(node.title);
      if (title.length >= 5 && objective.includes(title)) {
        links.push({ dayDate, nodeId: node.id });
      }
    }
  }

  if (links.length > 0) {
    await prisma.roadmapDayTopic.createMany({
      data: links,
      skipDuplicates: true,
    });
  }
}

async function main() {
  await seedSyllabus();
  await seedRoadmap();
  const [nodeCount, dayCount] = await Promise.all([
    prisma.syllabusNode.count(),
    prisma.roadmapDay.count(),
  ]);
  console.info(`Seeded ${nodeCount} syllabus nodes and ${dayCount} roadmap days.`);
}

main()
  .catch((error: unknown) => {
    console.error("Reference data seeding failed.", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
