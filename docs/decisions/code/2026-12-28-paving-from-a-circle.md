---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# The street's stones are laid by the shader, from how far along the road a cell is

**Decision.** The [dark town's paving](../design/2026-12-28-the-dark-towns-street.md) is GLSL in the meadow's shader (`ydSetts` in `world/yard-ground.ts`), like the [yards' marks](2026-12-27-yards-in-the-ground-map.md). The ground map tells each cell how far along the road it is and how far across, in three bytes that lay unused. No texture, mesh or draw call.

**Not the kit's paving.** The compiler's laid stones are a floor of their own, made when a scene is compiled. A generated land's road is a line on the lawn, worn in and sunk by the client, so a floor on it would need its own edge against the grass and its own bend.

**Along the road is an angle.** A byte that counts up the length of a road has to jump back to 0 somewhere, and the filtered map would smear every stone at the jump. So it is stored as the cosine and sine of a turn that comes round each 24 u (`STREET.round`), which blend truly everywhere. How long the pair is says how much is paved, so the stones end without another byte. The pattern repeats each 24 u, and the gaps, patches of mud and wear, which go by the place itself, hide that.

**Asked once for each stone.** How much is paved is worked out at the middle of the stone a cell lies in (`streetStone`), so where the paving breaks up, whole stones go missing instead of being sliced. It fades to nothing 4.5 u from the road, where the bytes across mean nothing any more; before it did, their blend with the empty cells drew thin slivers of stone in the grass.

**The kerb is cut stone, not paint.** Flat, it would lose the lit edge and the shadow that make it a kerb. `world/kit-kerb.ts` says where the stones lie, from the houses' outlines, and `kit-render.ts` (`townKerbs`) cuts each from the mountain's rock, one mesh for each 48 u. The ground's bends (`relief.ts`) carry them along like everything else that lies on it. The doors come from the placed houses (`kit-contact.ts` `groundPlan`): only a tower's stands in the middle of its wall.

**Limits.** 24 u has to be a whole number of stones, or a cut one shows at each turn. The stones follow the road that is nearest, so where two roads meet inside a town their courses meet at a seam.
