import type { CustomEffectDefinitionDb } from "@realm/database";
import {
  CustomEffectScope,
  EffectCategory,
  EffectSourceKind,
  RealmError,
  Splat,
} from "@realm/common";
import {
  CustomEffectRepository,
  DatabaseEffectDefinitionProvider,
  toCustomEffectRecord,
} from "../src/custom-effect.repository";

const mockSelectLimit = jest.fn();
const mockSelectWhere = jest.fn();
const mockSelectFrom = jest.fn();
const mockSelect = jest.fn();
const mockInsertReturning = jest.fn();
const mockInsertValues = jest.fn();
const mockInsert = jest.fn();
const mockUpdateReturning = jest.fn();
const mockUpdateWhere = jest.fn();
const mockUpdateSet = jest.fn();
const mockUpdate = jest.fn();
const mockDeleteWhere = jest.fn();
const mockDelete = jest.fn();

jest.mock("@realm/database", () => ({
  customEffectDefinitions: {
    id: "custom_effect_definitions.id",
    slug: "custom_effect_definitions.slug",
    scope: "custom_effect_definitions.scope",
    chronicleId: "custom_effect_definitions.chronicleId",
    creatorUserId: "custom_effect_definitions.creatorUserId",
    splats: "custom_effect_definitions.splats",
    definition: "custom_effect_definitions.definition",
    createdAt: "custom_effect_definitions.createdAt",
    lastUpdated: "custom_effect_definitions.lastUpdated",
  },
  db: {
    select: (...args: unknown[]) => mockSelect(...args),
    insert: (...args: unknown[]) => mockInsert(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}));

describe("CustomEffectRepository & DatabaseEffectDefinitionProvider", () => {
  const sampleRow: CustomEffectDefinitionDb = {
    id: "123456789012345678",
    slug: "homebrew:shadow-armor",
    scope: CustomEffectScope.Chronicle,
    chronicleId: "222222222222222222",
    creatorUserId: "333333333333333333",
    splats: [Splat.Vampire5th],
    definition: {
      slug: "homebrew:shadow-armor",
      name: "Shadow Armor",
      description: "Temporary shadow shroud.",
      category: EffectCategory.Buff,
      defaultDuration: { kind: "manual" },
      stacking: "refresh",
      maxStacks: 1,
      toggleable: true,
      defaultEnabled: true,
      tags: [],
      modifiers: [],
      triggers: [],
    },
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    lastUpdated: new Date("2026-12-01T00:00:00.000Z"),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockSelect.mockReturnValue({ from: mockSelectFrom });
    mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
    mockSelectWhere.mockReturnValue({ limit: mockSelectLimit });
    mockInsert.mockReturnValue({ values: mockInsertValues });
    mockInsertValues.mockReturnValue({ returning: mockInsertReturning });
    mockUpdate.mockReturnValue({ set: mockUpdateSet });
    mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
    mockUpdateWhere.mockReturnValue({ returning: mockUpdateReturning });
    mockDelete.mockReturnValue({ where: mockDeleteWhere });
  });

  it("validates and maps database rows via toCustomEffectRecord", () => {
    const record = toCustomEffectRecord(sampleRow);
    expect(record.slug).toBe("homebrew:shadow-armor");
    expect(record.definition.name).toBe("Shadow Armor");

    expect(() =>
      toCustomEffectRecord({
        ...sampleRow,
        definition: { name: "Missing Slug" },
      })
    ).toThrow(RealmError);
  });

  it("resolves custom definitions by Snowflake ID and slug via provider", async () => {
    mockSelectLimit.mockResolvedValue([sampleRow]);
    const repo = new CustomEffectRepository();
    const provider = new DatabaseEffectDefinitionProvider(repo);

    const byId = await provider.getByRef(EffectSourceKind.Custom, sampleRow.id);
    expect(byId?.name).toBe("Shadow Armor");

    const bySlug = await provider.getByRef(
      EffectSourceKind.Custom,
      sampleRow.slug,
      { chronicleId: sampleRow.chronicleId }
    );
    expect(bySlug?.slug).toBe("homebrew:shadow-armor");

    const ignored = await provider.getByRef(
      EffectSourceKind.Content,
      "v5:effect:blood-surge"
    );
    expect(ignored).toBeNull();
  });

  it("batch-resolves and lists catalog entries filtered by splat and search", async () => {
    const repo = new CustomEffectRepository();
    const provider = new DatabaseEffectDefinitionProvider(repo);

    // findManyByIds resolves directly from where() without .limit()
    mockSelectWhere.mockResolvedValueOnce([sampleRow]);
    const batch = await provider.getManyByRefs([
      { source: EffectSourceKind.Custom, refId: sampleRow.id },
    ]);
    expect(batch.get(`custom:${sampleRow.id}`)?.name).toBe("Shadow Armor");

    mockSelectWhere.mockResolvedValueOnce([sampleRow]);
    const listed = await provider.listAvailable({
      chronicleId: sampleRow.chronicleId,
      splat: Splat.Vampire5th,
      search: "shadow",
    });
    expect(listed).toHaveLength(1);
    expect(listed[0]?.refId).toBe(sampleRow.id);
  });

  it("creates, updates, and deletes records via repository", async () => {
    const repo = new CustomEffectRepository();
    mockInsertReturning.mockResolvedValue([sampleRow]);
    const created = await repo.create({
      id: sampleRow.id,
      slug: sampleRow.slug,
      scope: CustomEffectScope.Chronicle,
      chronicleId: sampleRow.chronicleId,
      creatorUserId: sampleRow.creatorUserId,
      splats: [Splat.Vampire5th],
      definition: toCustomEffectRecord(sampleRow).definition,
    });
    expect(created.id).toBe(sampleRow.id);

    mockUpdateReturning.mockResolvedValue([]);
    await expect(
      repo.update({ id: sampleRow.id, slug: "updated" })
    ).rejects.toThrow(RealmError);

    mockDeleteWhere.mockResolvedValue(undefined);
    await repo.delete(sampleRow.id);
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });
});
