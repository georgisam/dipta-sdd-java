package academy.aicode.astrobookings.service;

import academy.aicode.astrobookings.model.Launch;
import academy.aicode.astrobookings.model.LaunchStatus;
import academy.aicode.astrobookings.repository.LaunchRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class LaunchService {
    private final LaunchRepository repository;
    private final RocketService rocketService;

    public LaunchService(LaunchRepository repository, RocketService rocketService) {
        this.repository = repository;
        this.rocketService = rocketService;
    }

    public List<Launch> getAllLaunches() {
        return repository.findAll();
    }

    public Optional<Launch> getLaunchById(UUID id) {
        return repository.findById(id);
    }

    public Launch createLaunch(Launch launch) {
        validateRocketId(launch.getRocketId());
        launch.setStatus(LaunchStatus.created);
        return repository.save(launch);
    }

    public Launch updateLaunch(UUID id, Launch launchData) {
        Launch launch = repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Launch not found"));

        if (launch.getStatus() == LaunchStatus.cancelled) {
            throw new IllegalStateException("Cannot update a cancelled launch");
        }

        launch.setRocketId(launchData.getRocketId());
        launch.setLaunchTime(launchData.getLaunchTime());
        launch.setPricePerTicket(launchData.getPricePerTicket());
        launch.setMinimumOccupancy(launchData.getMinimumOccupancy());
        launch.setStatus(launchData.getStatus());

        return repository.save(launch);
    }

    private void validateRocketId(UUID rocketId) {
        if (rocketId == null || rocketService.getRocketById(rocketId).isEmpty()) {
            throw new IllegalArgumentException("Valid rocket ID is required");
        }
    }
}
