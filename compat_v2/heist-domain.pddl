; The planner receives sightings only from sensors in the same sector.
; A contact is a transient observation, not the diver's true global position.
(define (domain station-security)
  (:requirements :strips :typing)
  (:types unit sector)
  (:predicates
    (at ?u - unit ?s - sector) (passage ?from - sector ?to - sector)
    (online ?u - unit) (officer ?u - unit) (scanner ?u - unit)
    (patrolling ?u - unit) (assigned ?u - unit ?s - sector)
    (optical ?s - sector) (thermal ?s - sector) (local-view ?g - unit ?s - sector)
    (report ?s - sector) (checked ?s - sector)
    (warned ?g - unit ?s - sector) (warrant ?g - unit ?s - sector) (detained ?g - unit ?s - sector))

  (:action move
    :parameters (?u - unit ?a - sector ?b - sector)
    :precondition (and (online ?u) (patrolling ?u) (at ?u ?a) (passage ?a ?b))
    :effect (and (not (at ?u ?a)) (at ?u ?b)))

  ; No travel towards a shared sighting before the drone actually transmits.
  (:action respond
    :parameters (?g - unit ?a - sector ?b - sector ?target - sector)
    :precondition (and (online ?g) (officer ?g) (at ?g ?a) (passage ?a ?b)
                       (assigned ?g ?target) (report ?target))
    :effect (and (not (at ?g ?a)) (at ?g ?b)))

  (:action transmit
    :parameters (?d - unit ?s - sector)
    :precondition (and (online ?d) (scanner ?d) (at ?d ?s) (optical ?s))
    :effect (report ?s))

  (:action sweep
    :parameters (?d - unit ?s - sector)
    :precondition (and (online ?d) (scanner ?d) (at ?d ?s) (thermal ?s))
    :effect (report ?s))

  (:action inspect
    :parameters (?g - unit ?s - sector)
    :precondition (and (online ?g) (officer ?g) (at ?g ?s) (assigned ?g ?s) (report ?s))
    :effect (and (checked ?s) (not (report ?s))))

  (:action challenge
    :parameters (?g - unit ?s - sector)
    :precondition (and (online ?g) (officer ?g) (at ?g ?s) (local-view ?g ?s))
    :effect (warned ?g ?s))

  ; A warrant is created between phases, only if the specific warned diver
  ; is still exposed to the guard after the player had a full response turn.
  (:action detain
    :parameters (?g - unit ?s - sector)
    :precondition (and (online ?g) (officer ?g) (at ?g ?s) (local-view ?g ?s) (warrant ?g ?s))
    :effect (detained ?g ?s))
)
