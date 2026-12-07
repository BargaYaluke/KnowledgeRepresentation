; STRIPS with typing. The task file reflects only information currently
; sensed by security. The scheduler supplies fresh facts between actions.
(define (domain station-security)
  (:requirements :strips :typing)
  (:types unit sector)
  (:predicates
    (at ?u - unit ?s - sector) (passage ?from - sector ?to - sector)
    (online ?u - unit) (officer ?u - unit) (scanner ?u - unit)
    (patrolling ?u - unit) (assigned ?g - unit ?target - sector)
    (optical ?s - sector) (thermal ?s - sector) (report ?s - sector)
    (checked ?s - sector) (local-view ?g - unit ?s - sector)
    (secured ?g - unit ?s - sector))
  (:action move
    :parameters (?u - unit ?a - sector ?b - sector)
    :precondition (and (online ?u) (patrolling ?u) (at ?u ?a) (passage ?a ?b))
    :effect (and (not (at ?u ?a)) (at ?u ?b)))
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
  ; This is a physical contact reaction, not a movement point. A transmitted
  ; location, tracking beacon or heat signature alone can never secure a room.
  (:action intercept
    :parameters (?g - unit ?s - sector)
    :precondition (and (online ?g) (officer ?g) (at ?g ?s) (local-view ?g ?s))
    :effect (secured ?g ?s)))

