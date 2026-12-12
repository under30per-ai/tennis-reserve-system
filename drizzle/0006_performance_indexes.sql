CREATE INDEX "idx_reservations_instance_status" ON "reservations" ("lesson_instance_id","status");--> statement-breakpoint
CREATE INDEX "idx_notifications_member_created" ON "notifications" ("member_id","created_at");
