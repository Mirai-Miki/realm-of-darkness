/**
 * REST Controller exposing Zod-validated endpoints for the Character Effect System.
 *
 * @packageDocumentation
 */

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import {
  CustomEffectScopeSchema,
  EffectCategorySchema,
  EffectDefinitionDataSchema,
  EffectDefinitionRefDataSchema,
  EffectDurationSpecDataSchema,
  NarrativeScopeSchema,
  SnowflakeSchema,
  SplatSchema,
} from "@realm/common";
import { EffectsService } from "./effects.service";

const ApplyEffectBodySchema = z
  .object({
    definitionRef: EffectDefinitionRefDataSchema.optional(),
    inlineDefinition: EffectDefinitionDataSchema.optional(),
    durationOverride: EffectDurationSpecDataSchema.optional(),
    enabled: z.boolean().optional(),
    notes: z.string().max(300).optional(),
  })
  .refine(
    (d) => d.definitionRef !== undefined || d.inlineDefinition !== undefined,
    { message: "Must supply definitionRef or inlineDefinition" }
  );

const ToggleEffectBodySchema = z.object({
  enabled: z.boolean().optional(),
});

const NarrativeEndBodySchema = z.object({
  scope: NarrativeScopeSchema,
});

const CreateCustomEffectBodySchema = z.object({
  slug: z.string().min(1).max(160),
  scope: CustomEffectScopeSchema,
  chronicleId: SnowflakeSchema.nullable().optional(),
  creatorUserId: SnowflakeSchema,
  splats: z.array(SplatSchema).nullable().optional(),
  definition: EffectDefinitionDataSchema,
});

const UpdateCustomEffectBodySchema = z.object({
  slug: z.string().min(1).max(160).optional(),
  splats: z.array(SplatSchema).nullable().optional(),
  definition: EffectDefinitionDataSchema.optional(),
});

const CatalogQuerySchema = z.object({
  splat: SplatSchema.optional(),
  category: EffectCategorySchema.optional(),
  chronicleId: SnowflakeSchema.optional(),
  userId: SnowflakeSchema.optional(),
  search: z.string().max(100).optional(),
});

/**
 * Validates input using a Zod schema, converting failures into HTTP 400 responses.
 */
function parseOrBadRequest<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException(result.error.message);
  }
  return result.data;
}

/**
 * Controller providing HTTP endpoints for effect catalogs, resolved sheets,
 * active effect mutations, narrative scope expiry, and homebrew effect CRUD.
 */
@Controller()
export class EffectsController {
  constructor(private readonly effectsService: EffectsService) {}

  /**
   * Lists available official static and custom database effect definitions.
   */
  @Get("effects/catalog")
  public async listCatalog(@Query() query: unknown) {
    const filter = parseOrBadRequest(CatalogQuerySchema, query);
    return this.effectsService.listCatalog(filter);
  }

  /**
   * Returns a character sheet with all active effects resolved non-destructively.
   */
  @Get("characters/:id/resolved")
  public async getResolvedCharacter(@Param("id") id: string) {
    const characterId = parseOrBadRequest(SnowflakeSchema, id);
    return this.effectsService.getResolvedCharacter(characterId);
  }

  /**
   * Attaches a static, custom, or inline effect to a character.
   */
  @Post("characters/:id/effects")
  public async applyEffect(@Param("id") id: string, @Body() body: unknown) {
    const characterId = parseOrBadRequest(SnowflakeSchema, id);
    const payload = parseOrBadRequest(ApplyEffectBodySchema, body);
    return this.effectsService.applyEffect(characterId, payload);
  }

  /**
   * Toggles or explicitly sets an active effect's `enabled` state.
   */
  @Patch("characters/:id/effects/:effectId")
  public async toggleEffect(
    @Param("id") id: string,
    @Param("effectId") effectId: string,
    @Body() body: unknown
  ) {
    const characterId = parseOrBadRequest(SnowflakeSchema, id);
    const instanceId = parseOrBadRequest(SnowflakeSchema, effectId);
    const payload = parseOrBadRequest(ToggleEffectBodySchema, body ?? {});
    return this.effectsService.toggleEffect(
      characterId,
      instanceId,
      payload.enabled
    );
  }

  /**
   * Removes an active effect from a character sheet.
   */
  @Delete("characters/:id/effects/:effectId")
  public async removeEffect(
    @Param("id") id: string,
    @Param("effectId") effectId: string
  ) {
    const characterId = parseOrBadRequest(SnowflakeSchema, id);
    const instanceId = parseOrBadRequest(SnowflakeSchema, effectId);
    await this.effectsService.removeEffect(characterId, instanceId);
    return { deleted: true };
  }

  /**
   * Expires narrative-scoped effects across all characters in a chronicle.
   */
  @Post("chronicles/:id/effects/narrative-end")
  public async endNarrativeScope(
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const chronicleId = parseOrBadRequest(SnowflakeSchema, id);
    const payload = parseOrBadRequest(NarrativeEndBodySchema, body);
    return this.effectsService.endNarrativeScopeForChronicle(
      chronicleId,
      payload.scope
    );
  }

  /**
   * Lists custom homebrew effect definitions scoped to a chronicle or user.
   */
  @Get("custom-effects")
  public async listCustomEffects(@Query() query: unknown) {
    const parsed = parseOrBadRequest(
      z.object({
        chronicleId: SnowflakeSchema.optional(),
        userId: SnowflakeSchema.optional(),
      }),
      query
    );
    return this.effectsService.listCustomEffects(parsed);
  }

  /**
   * Creates a new custom homebrew effect definition.
   */
  @Post("custom-effects")
  public async createCustomEffect(@Body() body: unknown) {
    const payload = parseOrBadRequest(CreateCustomEffectBodySchema, body);
    return this.effectsService.createCustomEffect(payload);
  }

  /**
   * Updates an existing custom homebrew effect definition.
   */
  @Patch("custom-effects/:id")
  public async updateCustomEffect(
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const effectId = parseOrBadRequest(SnowflakeSchema, id);
    const payload = parseOrBadRequest(UpdateCustomEffectBodySchema, body);
    return this.effectsService.updateCustomEffect({ id: effectId, ...payload });
  }

  /**
   * Deletes a custom homebrew effect definition.
   */
  @Delete("custom-effects/:id")
  public async deleteCustomEffect(@Param("id") id: string) {
    const effectId = parseOrBadRequest(SnowflakeSchema, id);
    await this.effectsService.deleteCustomEffect(effectId);
    return { deleted: true };
  }
}
