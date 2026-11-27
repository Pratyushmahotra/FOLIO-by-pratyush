import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.info("Seeding Folio library database...");

  // 1. Categories
  const categoryDefs = [
    { name: "Architecture & Cities", slug: "architecture-cities", description: "Spatial design, urban ecology, and civic form." },
    { name: "Computational Biology", slug: "computational-biology", description: "Protein modeling, genomics, and living systems." },
    { name: "Philosophy of Science", slug: "philosophy-of-science", description: "Epistemology, method, and history of ideas." },
    { name: "Climate & Earth", slug: "climate-earth", description: "Hydrology, atmospheric modeling, and ecological resilience." },
    { name: "AI & Systems", slug: "ai-systems", description: "Distributed computing, alignment, and human-centered tooling." },
  ];

  const categories = await Promise.all(
    categoryDefs.map((c) =>
      prisma.category.upsert({
        where: { slug: c.slug },
        create: c,
        update: { description: c.description },
      })
    )
  );

  // 2. Seed Users
  const elena = await prisma.user.upsert({
    where: { handle: "elena_vance" },
    create: {
      handle: "elena_vance",
      email: "elena.vance@eth-library.edu",
      primaryContactType: "EMAIL",
      role: "VERIFIED",
      profile: {
        create: {
          displayName: "Dr. Elena Vance",
          bio: "Urban hydrologist researching sponge cities, permeable pavements, and quiet civic architecture.",
          profession: "Principal Researcher",
          institution: "ETH Urban Hydrology Lab",
          expertise: "Urban Ecology",
          pointsTotal: 140,
          linksJson: [{ label: "ORCID", url: "https://orcid.org/0000-0002-1825-0097" }],
        },
      },
    },
    update: {},
  });

  const marcus = await prisma.user.upsert({
    where: { handle: "marcus_chen" },
    create: {
      handle: "marcus_chen",
      email: "marcus.chen@biocompute.org",
      primaryContactType: "EMAIL",
      role: "VERIFIED",
      profile: {
        create: {
          displayName: "Prof. Marcus Chen",
          bio: "Computational biochemist exploring slow-folding proteins, cryo-EM maps, and open-science notebooks.",
          profession: "Associate Professor",
          institution: "Pacific Institute of Biosciences",
          expertise: "Structural Biology",
          pointsTotal: 110,
        },
      },
    },
    update: {},
  });

  const admin = await prisma.user.upsert({
    where: { handle: "folio_curator" },
    create: {
      handle: "folio_curator",
      email: "curator@folio.local",
      primaryContactType: "EMAIL",
      role: "ADMIN",
      profile: {
        create: {
          displayName: "Aria Solis",
          bio: "Chief Librarian & Moderation Lead at Folio.",
          profession: "Editorial Curator",
          institution: "Folio Archive",
          expertise: "Digital Libraries",
          pointsTotal: 200,
        },
      },
    },
    update: {},
  });

  // 3. Seed Published Articles with Varied Covers
  const sampleArticles = [
    {
      slug: "sponge-districts-and-quiet-hydrology",
      authorId: elena.id,
      categoryId: categories[0].id,
      title: "Sponge Districts and Quiet Urban Hydrology",
      subtitle: "How porous courtyards and bioswales cool dense cities without concrete megaprojects.",
      articleType: "PAPER" as const,
      isQuietPick: true,
      allowDownload: true,
      readingTimeMin: 9,
      citationCount: 14,
      viewCount: 380,
      contentHtml:
        "<h2>1. Rethinking Impervious Ground</h2><p>Contemporary cities treat rainfall as an engineering nuisance to be piped away as rapidly as possible. Yet empirical field studies across Zurich, Copenhagen, and Singapore demonstrate that decentralised retention courtyards reduce peak storm surge by 42% while lowering summer street-level temperatures by 2.3°C.</p><blockquote>Water slows down where architecture invites stillness.</blockquote><h2>2. Measured Retention Profiles</h2><p>Using paired piezometers across twelve municipal blocks, we observed sustained infiltration rates even during consecutive 50-year rain events.</p>",
      plainText:
        "Rethinking Impervious Ground. Contemporary cities treat rainfall as an engineering nuisance to be piped away as rapidly as possible. Yet empirical field studies across Zurich, Copenhagen, and Singapore demonstrate that decentralised retention courtyards reduce peak storm surge by 42% while lowering summer street-level temperatures.",
      gist: "Field measurements across twelve urban blocks show that decentralised bioswales and porous courtyards cut storm runoff by 42% while measurably cooling summer streets.",
      cover: {
        kind: "UNSPLASH" as const,
        imageUrl: "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=900&q=80",
        aspectRatio: "3/4",
        altText: "Minimalist architectural courtyard bathed in warm morning shadows",
        creditName: "Spacejoy",
        creditUrl: "https://unsplash.com/@spacejoy",
        license: "Unsplash License",
      },
      sources: [
        { title: "Urban Sponge Typologies — ETH Field Report 2025", url: "https://ethz.ch", domain: "ethz.ch", validated: true },
      ],
    },
    {
      slug: "folding-kinetics-in-crowded-cells",
      authorId: marcus.id,
      categoryId: categories[1].id,
      title: "Folding Kinetics Inside Crowded Cellular Environments",
      subtitle: "Why dilute-solution test tubes mispredict chaperone-assisted folding pathways.",
      articleType: "PAPER" as const,
      isQuietPick: true,
      allowDownload: true,
      readingTimeMin: 12,
      citationCount: 22,
      viewCount: 510,
      contentHtml:
        "<h2>Beyond Dilute Buffers</h2><p>Macromolecules occupy up to 35% of cytoplasmic volume. Under excluded-volume crowding, intermediate molten-globule states experience altered viscosity and transient nonspecific interactions.</p><p>Our coarse-grained Langevin simulations reconcile single-molecule FRET trajectories with in-cell NMR relaxation measurements.</p>",
      plainText:
        "Macromolecules occupy up to 35% of cytoplasmic volume. Under excluded-volume crowding, intermediate molten-globule states experience altered viscosity and transient nonspecific interactions. Our coarse-grained Langevin simulations reconcile single-molecule FRET trajectories with in-cell NMR.",
      gist: "Simulations paired with in-cell NMR reveal how 35% cytoplasmic crowding reshapes protein folding intermediates compared to classical dilute buffer experiments.",
      cover: {
        kind: "UNSPLASH" as const,
        imageUrl: "https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=900&q=80",
        aspectRatio: "4/5",
        altText: "Laboratory glassware and analytical instrumentation in soft focus",
        creditName: "Hans Reniers",
        creditUrl: "https://unsplash.com/@hansreniers",
        license: "Unsplash License",
      },
      sources: [
        { title: "Protein Crowding Benchmarks — PDB Study", url: "https://www.rcsb.org", domain: "rcsb.org", validated: true },
      ],
    },
    {
      slug: "notes-on-slow-reading-tools",
      authorId: admin.id,
      categoryId: categories[2].id,
      title: "Notes on Slow Reading Tools and Calm Margins",
      subtitle: "Why typography, generous margins, and visual cover indexes deepen comprehension.",
      articleType: "ARTICLE" as const,
      isQuietPick: true,
      allowDownload: false,
      readingTimeMin: 6,
      citationCount: 7,
      viewCount: 290,
      contentHtml:
        "<h2>The Architecture of Attention</h2><p>Reading on screens too often resembles walking through an airport terminal. By returning to book-like line measures, serif prose, and unhurried visual curation, digital libraries can foster genuine synthesis rather than skimming.</p>",
      plainText:
        "Reading on screens too often resembles walking through an airport terminal. By returning to book-like line measures, serif prose, and unhurried visual curation, digital libraries foster genuine synthesis.",
      gist: "Examines how 68-character serif line lengths, soft paper palettes, and visual cover boards restore deep comprehension in online reading.",
      cover: {
        kind: "ICON_GRADIENT" as const,
        iconName: "BookOpen",
        paletteKey: "warm-ochre",
        aspectRatio: "1/1",
        altText: "Warm ochre editorial icon cover for Notes on Slow Reading Tools",
      },
      sources: [],
    },
    {
      slug: "botanical-carbon-sinks-in-temperate-bogs",
      authorId: elena.id,
      categoryId: categories[3].id,
      title: "Botanical Carbon Sinks in Temperate Peatlands",
      subtitle: "Ten-year eddy covariance measurements across restored sphagnum wetlands.",
      articleType: "PAPER" as const,
      isQuietPick: false,
      allowDownload: true,
      readingTimeMin: 11,
      citationCount: 18,
      viewCount: 410,
      contentHtml:
        "<h2>Peatland Rewetting Dynamics</h2><p>Peatlands cover just 3% of land area yet hold twice the carbon of all global forests combined. Rewetting drained basins halts oxidative CO2 release within three seasons.</p>",
      plainText:
        "Peatlands cover just 3% of land area yet hold twice the carbon of all global forests combined. Rewetting drained basins halts oxidative CO2 release within three seasons.",
      gist: "A decade of flux-tower data confirms that rewetting drained temperate bogs reverses net carbon losses within three growing seasons.",
      cover: {
        kind: "UNSPLASH" as const,
        imageUrl: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=900&q=80",
        aspectRatio: "3/4",
        altText: "Close-up botanical photograph of green fern fronds in soft daylight",
        creditName: "Teemu Paananen",
        creditUrl: "https://unsplash.com/@xteemu",
        license: "Unsplash License",
      },
      sources: [],
    },
    {
      slug: "local-first-consensus-for-lab-notebooks",
      authorId: marcus.id,
      categoryId: categories[4].id,
      title: "Local-First Consensus for Collaborative Lab Notebooks",
      subtitle: "Using CRDTs and content-addressed logs so scientific records stay verifiable offline.",
      articleType: "ARTICLE" as const,
      isQuietPick: true,
      allowDownload: true,
      readingTimeMin: 8,
      citationCount: 9,
      viewCount: 245,
      contentHtml:
        "<h2>Reproducible Field Records</h2><p>Field stations and wet labs rarely enjoy uninterrupted cloud connectivity. Conflict-free replicated data types paired with cryptographic hashes preserve provenance from bench to publication.</p>",
      plainText:
        "Field stations and wet labs rarely enjoy uninterrupted cloud connectivity. Conflict-free replicated data types paired with cryptographic hashes preserve provenance from bench to publication.",
      gist: "Shows how CRDTs and content-addressed logs let research teams edit and verify experimental notebooks offline without merge conflicts.",
      cover: {
        kind: "TYPOGRAPHIC" as const,
        iconName: "Cpu",
        paletteKey: "slate-mist",
        aspectRatio: "4/3",
        altText: "Slate mist typographic cover for Local-First Consensus for Collaborative Lab Notebooks",
      },
      sources: [],
    },
    {
      slug: "archival-notebooks-and-marginalia",
      authorId: admin.id,
      categoryId: categories[2].id,
      title: "Archival Notebooks and the Craft of Marginalia",
      subtitle: "Lessons from seventeenth-century commonplace books for modern knowledge boards.",
      articleType: "ARTICLE" as const,
      isQuietPick: false,
      allowDownload: false,
      readingTimeMin: 7,
      citationCount: 5,
      viewCount: 195,
      contentHtml:
        "<h2>Organizing Fragmentary Insights</h2><p>Before search engines, scholars maintained thematic commonplace books where excerpts, diagrams, and cross-references lived side by side. Visual boards revive that spatial memory.</p>",
      plainText:
        "Before search engines, scholars maintained thematic commonplace books where excerpts, diagrams, and cross-references lived side by side. Visual boards revive that spatial memory.",
      gist: "Traces how historical commonplace books inspire modern visual curation boards that preserve context and serendipity.",
      cover: {
        kind: "PEXELS" as const,
        imageUrl: "https://images.pexels.com/photos/590493/pexels-photo-590493.jpeg?auto=compress&cs=tinysrgb&w=900",
        aspectRatio: "3/4",
        altText: "Open hardcover research notebooks and fountain pen on a wooden desk",
        creditName: "Janko Ferlic",
        creditUrl: "https://www.pexels.com/@element5",
        license: "Pexels License",
      },
      sources: [],
    },
  ];

  const createdArticles = [];
  for (const item of sampleArticles) {
    const existing = await prisma.article.findUnique({ where: { slug: item.slug } });
    if (existing) {
      createdArticles.push(existing);
      continue;
    }
    const created = await prisma.article.create({
      data: {
        slug: item.slug,
        authorId: item.authorId,
        categoryId: item.categoryId,
        title: item.title,
        subtitle: item.subtitle,
        contentHtml: item.contentHtml,
        plainText: item.plainText,
        status: "PUBLISHED",
        articleType: item.articleType,
        readingTimeMin: item.readingTimeMin,
        isVerifiedAuthor: true,
        isQuietPick: item.isQuietPick,
        allowDownload: item.allowDownload,
        citationCount: item.citationCount,
        viewCount: item.viewCount,
        publishedAt: new Date(),
        coverVisual: { create: item.cover },
        aiSummary: {
          create: {
            gist: item.gist,
            suggestedTagsJson: ["research", "monograph"],
            suggestedTopicsJson: ["library"],
            provider: "mock",
            modelName: "seed-curated",
            inputHash: item.slug,
          },
        },
        sources: { create: item.sources },
      },
    });
    createdArticles.push(created);
  }

  // 4. Sample Public Board & Topic Reading Circle
  const existingBoard = await prisma.board.findFirst({ where: { ownerId: elena.id } });
  if (!existingBoard && createdArticles.length >= 2) {
    await prisma.board.create({
      data: {
        ownerId: elena.id,
        title: "Resilient Cities & Natural Systems",
        slug: "resilient-cities-natural-systems",
        description: "Field papers connecting urban water design, peatland ecology, and calm infrastructure.",
        visibility: "PUBLIC",
        items: {
          create: [
            { articleId: createdArticles[0].id },
            { articleId: createdArticles[3]?.id || createdArticles[1].id },
          ],
        },
      },
    });
  }

  const existingCircle = await prisma.conversation.findFirst({ where: { type: "TOPIC_CIRCLE" } });
  if (!existingCircle) {
    await prisma.conversation.create({
      data: {
        type: "TOPIC_CIRCLE",
        title: "Urban Hydrology & Sponge Cities Reading Circle",
        description: "Open weekly seminar discussing field data and permeable architecture.",
        articleId: createdArticles[0]?.id,
        createdById: elena.id,
        participants: {
          create: [{ userId: elena.id, isAdmin: true }, { userId: marcus.id }],
        },
        messages: {
          create: {
            senderId: elena.id,
            body: "Welcome to the reading circle! Feel free to share regional hydrology papers or questions.",
          },
        },
      },
    });
  }

  console.info("Folio seed complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
