import "@typespec/http";
import "@typespec/openapi";
import "@typespec/json-schema";

using TypeSpec.Http;
using TypeSpec.OpenAPI;
using TypeSpec.JsonSchema;

@service(#{ title: "Call Calendar API" })
@info(#{ version: "1.0.0" })
@doc("API of the Call Calendar service: a guest without registration picks a meeting type and a free slot and books a meeting with the single calendar owner.\n\nTime zone. The schedule, the slot grid, the booking window and \"now\" are all Europe/Moscow. The offset on the wire is always `+03:00`; the contract has no time zone field or parameter.\n\nThe owner is not authenticated. Operations under `/owner` are unprotected: anyone who knows the URL can create a meeting type and read the upcoming meetings with guest names and emails. Authentication is not part of the scenario; the contract changes when it appears.\n\nErrors. Every business error is status 400 with an `ApiError` body; `code` tells the situations apart. An unknown route or method under `/api` is 404 `not_found`, an unexpected failure is 5xx `internal_error`; the body is the same `ApiError` model in both cases.")
@server("/api", "Application server")
namespace CallCalendar;

// Scalars

@doc("Calendar day in Europe/Moscow: YYYY-MM-DD")
scalar MoscowDate extends plainDate;

@doc("Start instant in Europe/Moscow: YYYY-MM-DDTHH:mm:00+03:00")
@format("date-time")
@pattern("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:00\\+03:00$")
scalar MoscowDateTime extends string;

@doc("UUID v4 in lowercase canonical form")
@format("uuid")
@pattern("^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")
scalar Uuid extends string;

@doc("Duration in minutes: 15..540, multiple of 15")
@minValue(15)
@maxValue(540)
@multipleOf(15)
scalar DurationMinutes extends int32;

@doc("Meeting type name: 1..100 characters, no leading or trailing whitespace")
@minLength(1)
@maxLength(100)
@pattern("^\\S([\\s\\S]*\\S)?$")
scalar MeetingTypeName extends string;

@doc("Meeting type description: 1..1000 characters, no leading or trailing whitespace")
@minLength(1)
@maxLength(1000)
@pattern("^\\S([\\s\\S]*\\S)?$")
scalar MeetingTypeDescription extends string;

@doc("Guest name: 1..100 characters, no leading or trailing whitespace")
@minLength(1)
@maxLength(100)
@pattern("^\\S([\\s\\S]*\\S)?$")
scalar GuestName extends string;

@doc("Guest email: ASCII, up to 254 characters")
@maxLength(254)
@pattern("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.(?:[A-Za-z]{2,}|xn--[A-Za-z0-9]+)$")
scalar GuestEmail extends string;

// Errors

@doc("Machine-readable error code. The list is closed: the backend never returns a code outside it")
enum ErrorCode {
  validationError: "validation_error",
  meetingTypeNotFound: "meeting_type_not_found",
  meetingTypeAlreadyExists: "meeting_type_already_exists",
  slotNotOnGrid: "slot_not_on_grid",
  slotOutsideSchedule: "slot_outside_schedule",
  slotInPast: "slot_in_past",
  slotOutsideWindow: "slot_outside_window",
  slotTaken: "slot_taken",
  notFound: "not_found",
  internalError: "internal_error",
}

@doc("One request schema violation")
model ErrorDetail {
  @doc("Body property name as in the contract")
  field: string;

  @doc("Human-readable Russian text shown to the user; unstable")
  message: string;
}

@error
@doc("Body of every error, application/json")
model ApiError {
  @statusCode statusCode: 400;

  @doc("Error code")
  code: ErrorCode;

  @doc("Human-readable Russian text shown to the user; unstable")
  message: string;

  @doc("Only for validation_error: all schema violations found, order not guaranteed")
  details?: ErrorDetail[];
}

// Models

@doc("Meeting type: a template created by the owner")
model MeetingType {
  @doc("Identifier, assigned by the server")
  id: Uuid;

  name: MeetingTypeName;

  description: MeetingTypeDescription;

  durationMinutes: DurationMinutes;
}

@doc("Request to create a meeting type")
model CreateMeetingTypeRequest {
  name: MeetingTypeName;

  description: MeetingTypeDescription;

  durationMinutes: DurationMinutes;
}

@doc("Request for the free slots of a day")
model ListFreeSlotsRequest {
  @doc("Meeting type identifier; defines the slot duration")
  meetingTypeId: Uuid;

  @doc("Day to list free slots for")
  date: MoscowDate;
}

@doc("Request to book a meeting")
model CreateMeetingRequest {
  @doc("Meeting type identifier")
  meetingTypeId: Uuid;

  @doc("Slot start")
  startsAt: MoscowDateTime;

  guestName: GuestName;

  guestEmail: GuestEmail;
}

@doc("Meeting: booked time in the owner's schedule")
model Meeting {
  @doc("Identifier, assigned by the server")
  id: Uuid;

  @doc("Meeting type chosen by the guest")
  meetingType: MeetingType;

  @doc("Meeting start")
  startsAt: MoscowDateTime;

  guestName: GuestName;

  guestEmail: GuestEmail;
}

@doc("Liveness response")
model HealthResponse {
  @doc("Always `ok`")
  status: "ok";
}

// Operations

@route("/meeting-types")
@get
@operationId("listMeetingTypes")
@summary("List meeting types")
@doc("All meeting types in creation order. The same list for the guest and the owner.")
op listMeetingTypes(): MeetingType[];

@route("/owner/meeting-types")
@post
@operationId("createMeetingType")
@summary("Create a meeting type")
@doc("Owner operation. The `name` + `durationMinutes` pair is unique.")
op createMeetingType(@body body: CreateMeetingTypeRequest): MeetingType | ApiError;

@route("/owner/meetings")
@get
@operationId("listUpcomingMeetings")
@summary("List upcoming meetings")
@doc("Owner operation. Meetings that have not started yet, by ascending `startsAt`.")
op listUpcomingMeetings(): Meeting[];

@route("/days")
@get
@operationId("listBookingDays")
@summary("Booking window days")
@doc("14 calendar days starting today in Europe/Moscow, ascending. Independent of the meeting type.")
op listBookingDays(): MoscowDate[];

@route("/slots")
@post
@operationId("listFreeSlots")
@summary("Free slots for a day")
@doc("Starts of the free slots for the meeting type on the day, ascending. The list reflects the moment of the request.")
op listFreeSlots(@body body: ListFreeSlotsRequest): MoscowDateTime[] | ApiError;

@route("/meetings")
@post
@operationId("createMeeting")
@summary("Book a meeting")
@doc("Creates a meeting in the owner's schedule. The occupancy check and the insert are atomic.")
op createMeeting(@body body: CreateMeetingRequest): Meeting | ApiError;

@route("/health")
@get
@operationId("health")
@summary("Liveness check")
op health(): HealthResponse;
