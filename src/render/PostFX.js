/** Provisoire (agent graphismes). */
export class PostFX { constructor(ctx) { this.ctx = ctx; } render() { this.ctx.renderer.render(this.ctx.scene, this.ctx.camera); } }
